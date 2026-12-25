<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;
use App\Core\Security;
use App\Middleware\ApiGuard;
use App\Models\SettingModel;
use App\Models\UserModel;

final class EconomyController
{
    public static function connectWallet(): never
    {
        $user = ApiGuard::requireAuthenticatedRequest();
        $body = Response::readJsonBody();
        $addr = trim((string)($body['wallet_address'] ?? ''));
        if ($addr === '' || strlen($addr) < 20 || strlen($addr) > 128) {
            Response::error('invalid_wallet', 'Invalid TON wallet address', 422);
        }
        $pdo = Database::pdo();
        $pdo->prepare('UPDATE `users` SET `wallet_address` = ? WHERE `id` = ?')->execute([$addr, (int)$user['id']]);
        Response::ok(['wallet_address' => $addr]);
    }

    public static function swapCpToGram(): never
    {
        $user = ApiGuard::requireAuthenticatedRequest();
        $body = Response::readJsonBody();
        $cpAmount = (int)($body['cp_amount'] ?? 0);
        $cfg = SettingModel::publicConfig();
        $rate = max(1, (int)$cfg['cp_per_gram']);
        if ($cpAmount < $rate) {
            Response::error('min_swap', 'Minimum swap is ' . $rate . ' CP', 422);
        }

        $pdo = Database::pdo();
        $ip = Security::clientIp();
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare('SELECT `points`, `balance` FROM `users` WHERE `id` = ? FOR UPDATE');
            $stmt->execute([(int)$user['id']]);
            $locked = $stmt->fetch();
            if (!is_array($locked) || (int)$locked['points'] < $cpAmount) {
                $pdo->rollBack();
                Response::error('insufficient_cp', 'Not enough Clans Points', 422);
            }
            $gramOut = round($cpAmount / $rate, 4);
            $newCp = (int)$locked['points'] - $cpAmount;
            $newGram = round((float)$locked['balance'] + $gramOut, 4);
            $pdo->prepare('UPDATE `users` SET `points` = ?, `balance` = ?, `lifetime_earned` = `lifetime_earned` + ? WHERE `id` = ?')
                ->execute([$newCp, $newGram, $gramOut, (int)$user['id']]);
            $refCode = 'SWAP_' . (int)$user['id'] . '_' . strtoupper(Security::randomHex(4));
            $pdo->prepare(
                'INSERT INTO `transactions` (`user_id`, `type`, `asset`, `amount`, `fee`, `net_amount`, `balance_after`, `status`, `ref_code`, `ip_address`, `data`)
                 VALUES (?, ?, ?, ?, 0.0000, ?, ?, ?, ?, ?, ?)'
            )->execute([
                (int)$user['id'],
                'swap_cp_to_gram',
                'GRAM',
                $gramOut,
                $gramOut,
                $newGram,
                'completed',
                $refCode,
                $ip,
                json_encode(['cp_spent' => $cpAmount, 'cp_per_gram' => $rate]),
            ]);
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            Response::error('swap_failed', 'Unable to complete swap', 500);
        }

        Response::ok([
            'points' => $newCp,
            'balance' => $newGram,
            'gram_added' => $gramOut,
            'transactions' => UserModel::recentTransactions((int)$user['id'], 20),
        ]);
    }

    public static function withdraw(): never
    {
        $user = ApiGuard::requireAuthenticatedRequest();
        $cfg = SettingModel::publicConfig();
        if (!$cfg['withdraw_enabled']) {
            Response::error('withdraw_paused', 'Withdrawals are currently paused', 403);
        }
        $body = Response::readJsonBody();
        $amount = round((float)($body['amount_gram'] ?? 0), 4);
        $wallet = trim((string)($body['wallet_address'] ?? ($user['wallet_address'] ?? '')));
        if ($wallet === '' || strlen($wallet) < 20) {
            Response::error('wallet_required', 'Connect your TON wallet first', 422);
        }
        if ($amount < (float)$cfg['min_withdraw_gram']) {
            Response::error('min_withdraw', 'Minimum withdrawal is ' . $cfg['min_withdraw_gram'] . ' GRAM', 422);
        }
        $fee = (float)$cfg['withdraw_fee_gram'];
        $net = round($amount - $fee, 4);
        if ($net <= 0) {
            Response::error('invalid_amount', 'Amount must exceed network fee', 422);
        }

        $pdo = Database::pdo();
        $ip = Security::clientIp();
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare('SELECT `balance` FROM `users` WHERE `id` = ? FOR UPDATE');
            $stmt->execute([(int)$user['id']]);
            $locked = $stmt->fetch();
            if (!is_array($locked) || (float)$locked['balance'] < $amount) {
                $pdo->rollBack();
                Response::error('insufficient_balance', 'Not enough GRAM balance', 422);
            }
            $newGram = round((float)$locked['balance'] - $amount, 4);
            $pdo->prepare('UPDATE `users` SET `balance` = ?, `wallet_address` = ? WHERE `id` = ?')
                ->execute([$newGram, $wallet, (int)$user['id']]);
            $refCode = 'WD_' . (int)$user['id'] . '_' . strtoupper(Security::randomHex(5));
            $status = $cfg['auto_payment_enabled'] ? 'processing' : 'pending';
            $pdo->prepare(
                'INSERT INTO `transactions` (`user_id`, `type`, `asset`, `amount`, `fee`, `net_amount`, `balance_after`, `status`, `ref_code`, `wallet_address`, `ip_address`, `data`)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                (int)$user['id'],
                'withdraw',
                'GRAM',
                $amount,
                $fee,
                $net,
                $newGram,
                $status,
                $refCode,
                $wallet,
                $ip,
                json_encode(['auto_payment' => $cfg['auto_payment_enabled']]),
            ]);
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            Response::error('withdraw_failed', 'Unable to queue withdrawal', 500);
        }

        Response::ok([
            'balance' => $newGram,
            'ref_code' => $refCode,
            'status' => $status,
            'net_amount' => $net,
            'transactions' => UserModel::recentTransactions((int)$user['id'], 20),
        ]);
    }

    public static function syncVillage(): never
    {
        $user = ApiGuard::requireAuthenticatedRequest();
        $body = Response::readJsonBody();
        $saveData = $body['village_save'] ?? null;
        $thLevel = max(1, min(20, (int)($body['town_hall_level'] ?? $user['town_hall_level'])));
        $trophies = max(0, (int)($body['trophies'] ?? $user['trophies']));

        $existingData = json_decode((string)($user['data'] ?? '{}'), true);
        if (!is_array($existingData)) {
            $existingData = [];
        }
        if ($saveData !== null) {
            $encodedSave = json_encode($saveData, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if ($encodedSave !== false && strlen($encodedSave) <= 524288) {
                $existingData['village_save'] = $saveData;
                $existingData['village_synced_utc'] = gmdate('Y-m-d\TH:i:s\Z');
            }
        }
        $pdo = Database::pdo();
        $pdo->prepare('UPDATE `users` SET `town_hall_level` = ?, `trophies` = ?, `data` = ? WHERE `id` = ?')
            ->execute([$thLevel, $trophies, json_encode($existingData, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), (int)$user['id']]);
        Response::ok(['synced' => true, 'town_hall_level' => $thLevel, 'trophies' => $trophies]);
    }
}

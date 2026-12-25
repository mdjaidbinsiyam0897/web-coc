<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Cache;
use App\Core\Database;
use App\Core\Security;
use PDO;

final class UserModel
{
    public static function findById(int $id): ?array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'SELECT `id`, `telegram_id`, `first_name`, `last_name`, `username`, `balance`, `referred_by`, `refer_id`, `points`, `lifetime_earned`, `squad_id`, `wallet_address`, `town_hall_level`, `trophies`, `status`, `joined_at`, `last_seen_at`, `data`
             FROM `users` WHERE `id` = ? LIMIT 1'
        );
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        return is_array($row) ? $row : null;
    }

    public static function findByTelegramId(int $telegramId): ?array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'SELECT `id`, `telegram_id`, `first_name`, `last_name`, `username`, `balance`, `referred_by`, `refer_id`, `points`, `lifetime_earned`, `squad_id`, `wallet_address`, `town_hall_level`, `trophies`, `status`, `joined_at`, `last_seen_at`, `data`
             FROM `users` WHERE `telegram_id` = ? LIMIT 1'
        );
        $stmt->execute([$telegramId]);
        $row = $stmt->fetch();
        return is_array($row) ? $row : null;
    }

    public static function upsertFromTelegram(array $tgUser, string $startParam, string $ip): array
    {
        $pdo = Database::pdo();
        $tgId = (int)$tgUser['id'];
        $firstName = mb_substr(trim((string)($tgUser['first_name'] ?? 'Chief')), 0, 120);
        $lastName = isset($tgUser['last_name']) && trim((string)$tgUser['last_name']) !== ''
            ? mb_substr(trim((string)$tgUser['last_name']), 0, 120)
            : null;
        $username = isset($tgUser['username']) && trim((string)$tgUser['username']) !== ''
            ? mb_substr(trim((string)$tgUser['username']), 0, 64)
            : null;

        $existing = self::findByTelegramId($tgId);
        if ($existing) {
            $upd = $pdo->prepare(
                'UPDATE `users` SET `first_name` = ?, `last_name` = ?, `username` = ?, `last_seen_at` = UTC_TIMESTAMP(), `ip_address` = ? WHERE `id` = ?'
            );
            $upd->execute([$firstName, $lastName, $username, $ip, (int)$existing['id']]);
            return self::findById((int)$existing['id']) ?? $existing;
        }

        $referrerId = null;
        $refCodeInput = '';
        if ($startParam !== '') {
            $refCodeInput = strtoupper(preg_replace('/^REF_/i', '', trim($startParam)));
        }
        if ($refCodeInput !== '' && preg_match('/^[A-Z0-9]{6,16}$/', $refCodeInput)) {
            $refStmt = $pdo->prepare('SELECT `id`, `telegram_id` FROM `users` WHERE `refer_id` = ? LIMIT 1');
            $refStmt->execute([$refCodeInput]);
            $refRow = $refStmt->fetch();
            if (is_array($refRow) && (int)$refRow['telegram_id'] !== $tgId) {
                $referrerId = (int)$refRow['id'];
            }
        }

        $referId = '';
        for ($i = 0; $i < 8; $i++) {
            $candidate = Security::randomReferCode(8);
            $chk = $pdo->prepare('SELECT `id` FROM `users` WHERE `refer_id` = ? LIMIT 1');
            $chk->execute([$candidate]);
            if (!$chk->fetch()) {
                $referId = $candidate;
                break;
            }
        }
        if ($referId === '') {
            $referId = Security::randomReferCode(10);
        }

        $cfg = SettingModel::publicConfig();
        $pdo->beginTransaction();
        try {
            $ins = $pdo->prepare(
                'INSERT INTO `users` (`telegram_id`, `first_name`, `last_name`, `username`, `balance`, `referred_by`, `refer_id`, `points`, `lifetime_earned`, `joined_at`, `last_seen_at`, `ip_address`, `data`)
                 VALUES (?, ?, ?, ?, 0.0000, ?, ?, 0, 0.0000, UTC_TIMESTAMP(), UTC_TIMESTAMP(), ?, ?)'
            );
            $initDataJson = json_encode(['quests' => [], 'streak_day' => 1, 'village_save' => null], JSON_UNESCAPED_SLASHES);
            $ins->execute([$tgId, $firstName, $lastName, $username, $referrerId, $referId, $ip, $initDataJson]);
            $newId = (int)$pdo->lastInsertId();

            if ($referrerId !== null) {
                $bonusCp = (int)$cfg['referral_bonus_cp'];
                $bonusGram = (float)$cfg['referral_bonus_gram'];
                $lockRef = $pdo->prepare('SELECT `balance`, `points` FROM `users` WHERE `id` = ? FOR UPDATE');
                $lockRef->execute([$referrerId]);
                $refBal = $lockRef->fetch();
                if (is_array($refBal)) {
                    $newRefGram = (float)$refBal['balance'] + $bonusGram;
                    $pdo->prepare(
                        'UPDATE `users` SET `points` = `points` + ?, `balance` = `balance` + ?, `lifetime_earned` = `lifetime_earned` + ? WHERE `id` = ?'
                    )->execute([$bonusCp, $bonusGram, $bonusGram, $referrerId]);
                    $pdo->prepare(
                        'INSERT INTO `transactions` (`user_id`, `type`, `asset`, `amount`, `fee`, `net_amount`, `balance_after`, `status`, `ref_code`, `ip_address`, `data`)
                         VALUES (?, ?, ?, ?, 0.0000, ?, ?, ?, ?, ?, ?)'
                    )->execute([
                        $referrerId,
                        'referral_bonus',
                        'GRAM',
                        $bonusGram,
                        $bonusGram,
                        $newRefGram,
                        'completed',
                        'REF_' . $referrerId . '_' . $newId,
                        $ip,
                        json_encode(['invited_user_id' => $newId, 'bonus_cp' => $bonusCp]),
                    ]);
                }
            }
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
        return self::findById($newId) ?? [];
    }

    public static function queueLastSeen(int $userId): void
    {
        $file = Cache::dir() . '/seen_queue.json';
        $fp = @fopen($file, 'c+');
        if (!$fp) {
            return;
        }
        flock($fp, LOCK_EX);
        $raw = stream_get_contents($fp);
        $map = is_string($raw) && $raw !== '' ? json_decode($raw, true) : [];
        if (!is_array($map)) {
            $map = [];
        }
        $map[(string)$userId] = gmdate('Y-m-d H:i:s');
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($map));
        fflush($fp);
        flock($fp, LOCK_UN);
        fclose($fp);
    }

    public static function flushSeenQueue(): int
    {
        $file = Cache::dir() . '/seen_queue.json';
        if (!is_file($file)) {
            return 0;
        }
        $fp = @fopen($file, 'c+');
        if (!$fp) {
            return 0;
        }
        flock($fp, LOCK_EX);
        $raw = stream_get_contents($fp);
        $map = is_string($raw) && $raw !== '' ? json_decode($raw, true) : [];
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, '{}');
        fflush($fp);
        flock($fp, LOCK_UN);
        fclose($fp);
        if (!is_array($map) || empty($map)) {
            return 0;
        }
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('UPDATE `users` SET `last_seen_at` = ? WHERE `id` = ?');
        $count = 0;
        foreach ($map as $uid => $utc) {
            $stmt->execute([(string)$utc, (int)$uid]);
            $count++;
        }
        return $count;
    }

    public static function recentTransactions(int $userId, int $limit = 20): array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'SELECT `id`, `type`, `asset`, `amount`, `fee`, `net_amount`, `balance_after`, `status`, `ref_code`, `created_at`
             FROM `transactions` WHERE `user_id` = ? ORDER BY `id` DESC LIMIT ?'
        );
        $stmt->bindValue(1, $userId, PDO::PARAM_INT);
        $stmt->bindValue(2, $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }

    public static function referralCount(int $userId): int
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM `users` WHERE `referred_by` = ?');
        $stmt->execute([$userId]);
        return (int)$stmt->fetchColumn();
    }

    public static function topSquads(bool $forceFresh = false): array
    {
        if (!$forceFresh) {
            $cached = Cache::get('leaderboard_squads');
            if (is_array($cached)) {
                return $cached;
            }
        }
        $pdo = Database::pdo();
        $stmt = $pdo->query('SELECT `id`, `name`, `tag`, `member_count`, `total_points` FROM `squads` WHERE `status` = 1 ORDER BY `total_points` DESC, `id` ASC LIMIT 20');
        $rows = $stmt ? $stmt->fetchAll() : [];
        Cache::set('leaderboard_squads', $rows);
        return $rows;
    }
}

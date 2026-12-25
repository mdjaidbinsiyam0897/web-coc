<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Env;
use App\Core\RateLimiter;
use App\Core\Response;
use App\Core\Security;
use App\Models\SecurityModel;
use App\Models\SettingModel;
use App\Models\UserModel;

final class AuthController
{
    public static function verify(): never
    {
        $ip = Security::clientIp();
        if (SecurityModel::isIpBlocked($ip)) {
            Response::error('ip_blocked', 'Access temporarily blocked', 403);
        }
        if (!RateLimiter::hit('auth_verify:' . $ip, 25, 60)) {
            Response::error('rate_limited', 'Too many auth attempts', 429);
        }

        $body = Response::readJsonBody();
        $initData = isset($body['initData']) && is_string($body['initData']) ? $body['initData'] : '';
        $botToken = SettingModel::botToken();

        $verified = Security::verifyTelegramInitData($initData, $botToken);
        if (!$verified) {
            if (Env::get('APP_ENV', 'production') === 'testing' && !empty($body['test_telegram_id'])) {
                $verified = [
                    'user' => [
                        'id' => (int)$body['test_telegram_id'],
                        'first_name' => (string)($body['test_first_name'] ?? 'TestChief'),
                        'last_name' => '',
                        'username' => (string)($body['test_username'] ?? 'testchief'),
                    ],
                    'start_param' => (string)($body['start_param'] ?? ''),
                ];
            } else {
                Security::logEvent('telegram_auth_failed', ['has_init_data' => $initData !== '']);
                Response::error('telegram_auth_required', 'Valid Telegram Mini App signature required', 401);
            }
        }

        $user = UserModel::upsertFromTelegram($verified['user'], (string)($verified['start_param'] ?? ''), $ip);
        if ((int)($user['status'] ?? 0) !== 1) {
            Response::error('account_banned', 'Account suspended', 403);
        }

        $session = SecurityModel::createSession((int)$user['id'], $ip, Security::userAgentHash());
        $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
        setcookie('cob_session', $session['session_token'], [
            'expires' => time() + Env::int('SESSION_TTL', 3600),
            'path' => '/api/',
            'secure' => $isHttps,
            'httponly' => true,
            'samesite' => 'Strict',
        ]);

        $userData = json_decode((string)($user['data'] ?? '{}'), true);
        if (!is_array($userData)) {
            $userData = [];
        }

        Response::ok([
            'session_token' => $session['session_token'],
            'csrf_token' => $session['csrf_token'],
            'expires_at' => $session['expires_at'],
            'config' => SettingModel::publicConfig(),
            'user' => [
                'id' => (int)$user['id'],
                'telegram_id' => (int)$user['telegram_id'],
                'first_name' => (string)$user['first_name'],
                'last_name' => $user['last_name'],
                'username' => $user['username'],
                'balance' => (float)$user['balance'],
                'points' => (int)$user['points'],
                'lifetime_earned' => (float)$user['lifetime_earned'],
                'refer_id' => (string)$user['refer_id'],
                'referred_count' => UserModel::referralCount((int)$user['id']),
                'squad_id' => $user['squad_id'] !== null ? (int)$user['squad_id'] : null,
                'wallet_address' => $user['wallet_address'],
                'town_hall_level' => (int)$user['town_hall_level'],
                'trophies' => (int)$user['trophies'],
                'joined_at_utc' => gmdate('Y-m-d\TH:i:s\Z', strtotime((string)$user['joined_at']) ?: time()),
                'last_seen_utc' => gmdate('Y-m-d\TH:i:s\Z', strtotime((string)$user['last_seen_at']) ?: time()),
                'village_save' => $userData['village_save'] ?? null,
            ],
            'transactions' => UserModel::recentTransactions((int)$user['id'], 20),
            'squads' => UserModel::topSquads(),
        ]);
    }
}

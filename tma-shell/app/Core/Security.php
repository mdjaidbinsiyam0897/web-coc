<?php
declare(strict_types=1);

namespace App\Core;

final class Security
{
    public static function clientIp(): string
    {
        $candidates = [
            $_SERVER['HTTP_CF_CONNECTING_IP'] ?? '',
            $_SERVER['HTTP_X_REAL_IP'] ?? '',
            $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0',
        ];
        foreach ($candidates as $ip) {
            $ip = trim((string)$ip);
            if ($ip !== '' && filter_var($ip, FILTER_VALIDATE_IP)) {
                return $ip;
            }
        }
        return '0.0.0.0';
    }

    public static function userAgentHash(): string
    {
        $ua = (string)($_SERVER['HTTP_USER_AGENT'] ?? 'unknown');
        return hash('sha256', $ua);
    }

    public static function header(string $name): string
    {
        $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
        return trim((string)($_SERVER[$key] ?? ''));
    }

    public static function randomHex(int $bytes = 32): string
    {
        return bin2hex(random_bytes($bytes));
    }

    public static function randomReferCode(int $length = 8): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $max = strlen($alphabet) - 1;
        $out = '';
        for ($i = 0; $i < $length; $i++) {
            $out .= $alphabet[random_int(0, $max)];
        }
        return $out;
    }

    public static function tokenHash(string $token): string
    {
        $pepper = Env::get('APP_KEY', 'clans_of_battle_default_key');
        return hash_hmac('sha256', $token, $pepper);
    }

    public static function verifyTelegramInitData(string $initData, string $botToken): ?array
    {
        if ($initData === '' || $botToken === '' || str_starts_with($botToken, 'PASTE_')) {
            return null;
        }
        parse_str($initData, $params);
        if (!isset($params['hash']) || !is_string($params['hash'])) {
            return null;
        }
        $receivedHash = $params['hash'];
        unset($params['hash']);
        ksort($params);
        $parts = [];
        foreach ($params as $k => $v) {
            if (is_array($v)) {
                return null;
            }
            $parts[] = $k . '=' . $v;
        }
        $dataCheckString = implode("\n", $parts);
        $secretKey = hash_hmac('sha256', $botToken, 'WebAppData', true);
        $expectedHash = bin2hex(hash_hmac('sha256', $dataCheckString, $secretKey, true));
        if (!hash_equals($expectedHash, $receivedHash)) {
            return null;
        }
        $authDate = isset($params['auth_date']) ? (int)$params['auth_date'] : 0;
        $maxAge = Env::int('TELEGRAM_AUTH_MAX_AGE', 300);
        if ($authDate <= 0 || abs(time() - $authDate) > $maxAge) {
            return null;
        }
        $userJson = isset($params['user']) && is_string($params['user']) ? $params['user'] : '';
        $user = json_decode($userJson, true);
        if (!is_array($user) || empty($user['id'])) {
            return null;
        }
        return [
            'user' => $user,
            'auth_date' => $authDate,
            'start_param' => isset($params['start_param']) ? trim((string)$params['start_param']) : '',
            'query_id' => isset($params['query_id']) ? trim((string)$params['query_id']) : '',
        ];
    }

    public static function logEvent(string $channel, array $context): void
    {
        $dir = dirname(__DIR__, 2) . '/storage/logs';
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }
        $line = json_encode([
            'utc' => gmdate('Y-m-d\TH:i:s\Z'),
            'ip' => self::clientIp(),
            'channel' => $channel,
            'ctx' => $context,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n";
        @file_put_contents($dir . '/security.log', $line, FILE_APPEND | LOCK_EX);
    }
}

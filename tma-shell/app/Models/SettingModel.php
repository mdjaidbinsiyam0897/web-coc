<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Cache;
use App\Core\Database;
use App\Core\Env;

final class SettingModel
{
    private const CACHE_KEY = 'settings_all';

    public static function all(bool $forceFresh = false): array
    {
        if (!$forceFresh) {
            $cached = Cache::get(self::CACHE_KEY);
            if (is_array($cached)) {
                return $cached;
            }
        }
        $pdo = Database::pdo();
        $stmt = $pdo->query('SELECT `key`, `value`, `data` FROM `settings`');
        $rows = $stmt ? $stmt->fetchAll() : [];
        $map = [];
        foreach ($rows as $r) {
            $map[(string)$r['key']] = (string)($r['value'] ?? '');
        }
        Cache::set(self::CACHE_KEY, $map, Env::int('CACHE_TTL', 3600));
        return $map;
    }

    public static function get(string $key, string $default = ''): string
    {
        $all = self::all();
        if (isset($all[$key]) && $all[$key] !== '') {
            return $all[$key];
        }
        return $default;
    }

    public static function publicConfig(): array
    {
        $all = self::all();
        $cpPerGram = max(1, (int)($all['cp_per_gram'] ?? 10));
        return [
            'app_name' => $all['app_name'] ?? Env::get('APP_NAME', 'Clans Of Battle'),
            'app_url' => $all['app_url'] ?? Env::get('APP_URL', 'https://clash-of-clans.sobarpay.co'),
            'bot_username' => ltrim((string)($all['bot_username'] ?? Env::get('BOT_USERNAME', 'CrownAndClansBot')), '@'),
            'cp_per_gram' => $cpPerGram,
            'withdraw_enabled' => ($all['withdraw_enabled'] ?? '1') === '1',
            'withdraw_open_hours' => (int)($all['withdraw_open_hours'] ?? 24),
            'auto_payment_enabled' => ($all['auto_payment_enabled'] ?? '0') === '1',
            'min_withdraw_gram' => (float)($all['min_withdraw_gram'] ?? 100),
            'withdraw_fee_gram' => (float)($all['withdraw_fee_gram'] ?? 5),
            'referral_bonus_cp' => (int)($all['referral_bonus_cp'] ?? 500),
            'referral_bonus_gram' => (float)($all['referral_bonus_gram'] ?? 50),
            'referral_commission_pct' => (int)($all['referral_commission_pct'] ?? 10),
        ];
    }

    public static function botToken(): string
    {
        $envToken = Env::get('BOT_TOKEN', '');
        if ($envToken !== '' && !str_starts_with($envToken, 'PASTE_')) {
            return $envToken;
        }
        return self::get('bot_token', '');
    }
}

<?php
declare(strict_types=1);

namespace App\Core;

final class Cache
{
    public static function dir(): string
    {
        $dir = dirname(__DIR__, 2) . '/storage/logs/cache';
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }
        return $dir;
    }

    private static function path(string $key): string
    {
        $safe = preg_replace('/[^a-zA-Z0-9._-]/', '_', $key);
        return self::dir() . '/' . $safe . '.json';
    }

    public static function get(string $key): mixed
    {
        $file = self::path($key);
        if (!is_file($file) || !is_readable($file)) {
            return null;
        }
        $raw = @file_get_contents($file);
        if (!is_string($raw) || $raw === '') {
            return null;
        }
        $decoded = json_decode($raw, true);
        if (!is_array($decoded) || !isset($decoded['expires_at'])) {
            return null;
        }
        if ((int)$decoded['expires_at'] < time()) {
            @unlink($file);
            return null;
        }
        return $decoded['value'] ?? null;
    }

    public static function set(string $key, mixed $value, ?int $ttl = null): bool
    {
        $ttl = $ttl ?? Env::int('CACHE_TTL', 3600);
        $file = self::path($key);
        $tmp = $file . '.' . bin2hex(random_bytes(6)) . '.tmp';
        $payload = json_encode([
            'created_at' => time(),
            'expires_at' => time() + max(10, $ttl),
            'value' => $value,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($payload === false) {
            return false;
        }
        if (@file_put_contents($tmp, $payload, LOCK_EX) === false) {
            return false;
        }
        return @rename($tmp, $file);
    }

    public static function forget(string $key): void
    {
        $file = self::path($key);
        if (is_file($file)) {
            @unlink($file);
        }
    }

    public static function purgeExpired(): int
    {
        $removed = 0;
        $files = glob(self::dir() . '/*.json') ?: [];
        $now = time();
        foreach ($files as $file) {
            $base = basename($file);
            if ($base === 'seen_queue.json') {
                continue;
            }
            $raw = @file_get_contents($file);
            $decoded = is_string($raw) ? json_decode($raw, true) : null;
            if (!is_array($decoded) || !isset($decoded['expires_at']) || (int)$decoded['expires_at'] < $now) {
                if (@unlink($file)) {
                    $removed++;
                }
            }
        }
        return $removed;
    }
}

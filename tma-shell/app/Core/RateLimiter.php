<?php
declare(strict_types=1);

namespace App\Core;

final class RateLimiter
{
    private static function dir(): string
    {
        $dir = dirname(__DIR__, 2) . '/storage/logs/ratelimit';
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }
        return $dir;
    }

    public static function hit(string $bucket, int $maxAttempts, int $windowSec): bool
    {
        $file = self::dir() . '/' . hash('sha256', $bucket) . '.json';
        $now = time();
        $fp = @fopen($file, 'c+');
        if (!$fp) {
            return true;
        }
        flock($fp, LOCK_EX);
        $raw = stream_get_contents($fp);
        $timestamps = is_string($raw) && $raw !== '' ? json_decode($raw, true) : [];
        if (!is_array($timestamps)) {
            $timestamps = [];
        }
        $cutoff = $now - $windowSec;
        $filtered = [];
        foreach ($timestamps as $ts) {
            if ((int)$ts > $cutoff) {
                $filtered[] = (int)$ts;
            }
        }
        $allowed = count($filtered) < $maxAttempts;
        if ($allowed) {
            $filtered[] = $now;
        }
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($filtered));
        fflush($fp);
        flock($fp, LOCK_UN);
        fclose($fp);
        return $allowed;
    }

    public static function recordCronStrike(string $ip, int $windowSec = 600): int
    {
        $file = self::dir() . '/cron_strike_' . hash('sha256', $ip) . '.json';
        $now = time();
        $fp = @fopen($file, 'c+');
        if (!$fp) {
            return 1;
        }
        flock($fp, LOCK_EX);
        $raw = stream_get_contents($fp);
        $strikes = is_string($raw) && $raw !== '' ? json_decode($raw, true) : [];
        if (!is_array($strikes)) {
            $strikes = [];
        }
        $cutoff = $now - $windowSec;
        $filtered = [];
        foreach ($strikes as $ts) {
            if ((int)$ts > $cutoff) {
                $filtered[] = (int)$ts;
            }
        }
        $filtered[] = $now;
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($filtered));
        fflush($fp);
        flock($fp, LOCK_UN);
        fclose($fp);
        return count($filtered);
    }
}

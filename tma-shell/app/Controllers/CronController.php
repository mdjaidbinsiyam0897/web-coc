<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Cache;
use App\Core\Env;
use App\Core\RateLimiter;
use App\Core\Security;
use App\Models\SecurityModel;
use App\Models\SettingModel;
use App\Models\UserModel;

final class CronController
{
    public static function run(): never
    {
        $ip = Security::clientIp();
        if (SecurityModel::isIpBlocked($ip)) {
            http_response_code(403);
            header('Connection: close');
            exit;
        }

        $minInterval = max(50, Env::int('CRON_MIN_INTERVAL', 50));
        $lockFile = Cache::dir() . '/cron.lock';
        $fp = @fopen($lockFile, 'c+');
        if (!$fp) {
            http_response_code(500);
            header('Connection: close');
            exit;
        }

        flock($fp, LOCK_EX);
        $raw = stream_get_contents($fp);
        $lastRun = is_string($raw) && trim($raw) !== '' ? (int)trim($raw) : 0;
        $now = time();

        if ($lastRun > 0 && ($now - $lastRun) < $minInterval) {
            flock($fp, LOCK_UN);
            fclose($fp);
            $strikes = RateLimiter::recordCronStrike($ip, 600);
            $maxStrikes = max(2, Env::int('CRON_BLOCK_STRIKES', 3));
            if ($strikes >= $maxStrikes) {
                SecurityModel::blockIp($ip, 'cron_spam_under_50s', Env::int('CRON_BLOCK_DURATION', 3600));
                Security::logEvent('cron_ip_blocked', ['strikes' => $strikes]);
                http_response_code(403);
            } else {
                http_response_code(429);
            }
            header('Connection: close');
            exit;
        }

        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, (string)$now);
        fflush($fp);
        flock($fp, LOCK_UN);
        fclose($fp);

        ignore_user_abort(true);
        set_time_limit($minInterval);

        $ack = json_encode(['ok' => true, 'accepted_utc' => gmdate('Y-m-d\TH:i:s\Z')]);
        http_response_code(202);
        header('Content-Type: application/json; charset=utf-8');
        header('Content-Length: ' . strlen((string)$ack));
        header('Connection: close');
        echo $ack;
        if (function_exists('fastcgi_finish_request')) {
            fastcgi_finish_request();
        } else {
            @ob_end_flush();
            @flush();
        }

        try {
            Cache::purgeExpired();
            SettingModel::all(true);
            UserModel::topSquads(true);
            UserModel::flushSeenQueue();
            SecurityModel::purgeExpired();
        } catch (\Throwable $e) {
            Security::logEvent('cron_error', ['msg' => $e->getMessage()]);
        }
        exit;
    }
}

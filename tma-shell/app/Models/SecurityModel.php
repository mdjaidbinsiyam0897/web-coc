<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Database;
use App\Core\Env;
use App\Core\Security;

final class SecurityModel
{
    public static function isIpBlocked(string $ip): bool
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'SELECT `id` FROM `security_records` WHERE `record_type` = ? AND `lookup_key` = ? AND (`expires_at` IS NULL OR `expires_at` > UTC_TIMESTAMP()) LIMIT 1'
        );
        $stmt->execute(['ip_block', $ip]);
        return (bool)$stmt->fetch();
    }

    public static function blockIp(string $ip, string $reason, int $durationSec): void
    {
        $pdo = Database::pdo();
        $expiresAt = gmdate('Y-m-d H:i:s', time() + max(60, $durationSec));
        $meta = json_encode(['reason' => $reason], JSON_UNESCAPED_SLASHES);
        $stmt = $pdo->prepare(
            'INSERT INTO `security_records` (`record_type`, `lookup_key`, `ip_address`, `hits`, `expires_at`, `data`)
             VALUES (?, ?, ?, 1, ?, ?)
             ON DUPLICATE KEY UPDATE `hits` = `hits` + 1, `expires_at` = VALUES(`expires_at`), `data` = VALUES(`data`)'
        );
        $stmt->execute(['ip_block', $ip, $ip, $expiresAt, $meta]);
    }

    public static function createSession(int $userId, string $ip, string $uaHash): array
    {
        $pdo = Database::pdo();
        $rawSession = Security::randomHex(32);
        $sessionHash = Security::tokenHash($rawSession);
        $csrfToken = Security::randomHex(24);
        $ttl = Env::int('SESSION_TTL', 3600);
        $expiresAt = gmdate('Y-m-d H:i:s', time() + max(300, $ttl));
        $stmt = $pdo->prepare(
            'INSERT INTO `security_records` (`record_type`, `lookup_key`, `user_id`, `csrf_token`, `ip_address`, `ua_hash`, `expires_at`)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute(['session', $sessionHash, $userId, $csrfToken, $ip, $uaHash, $expiresAt]);
        return [
            'session_token' => $rawSession,
            'csrf_token' => $csrfToken,
            'expires_at' => gmdate('Y-m-d\TH:i:s\Z', time() + max(300, $ttl)),
        ];
    }

    public static function validateSession(string $rawSession, string $csrfToken, string $ip, string $uaHash): ?array
    {
        if ($rawSession === '' || $csrfToken === '') {
            return null;
        }
        $pdo = Database::pdo();
        $sessionHash = Security::tokenHash($rawSession);
        $stmt = $pdo->prepare(
            'SELECT `id`, `user_id`, `csrf_token`, `ip_address`, `ua_hash`, `expires_at`
             FROM `security_records`
             WHERE `record_type` = ? AND `lookup_key` = ? AND `expires_at` > UTC_TIMESTAMP()
             LIMIT 1'
        );
        $stmt->execute(['session', $sessionHash]);
        $row = $stmt->fetch();
        if (!is_array($row)) {
            return null;
        }
        if (!hash_equals((string)$row['csrf_token'], $csrfToken)) {
            return null;
        }
        if ((string)$row['ua_hash'] !== $uaHash) {
            return null;
        }
        return $row;
    }

    public static function consumeNonce(string $nonce, int $userId, string $ip): bool
    {
        if (strlen($nonce) < 16 || strlen($nonce) > 128) {
            return false;
        }
        $pdo = Database::pdo();
        $nonceHash = hash('sha256', $userId . ':' . $nonce);
        $expiresAt = gmdate('Y-m-d H:i:s', time() + Env::int('NONCE_TTL', 180));
        $stmt = $pdo->prepare(
            'INSERT IGNORE INTO `security_records` (`record_type`, `lookup_key`, `user_id`, `ip_address`, `expires_at`)
             VALUES (?, ?, ?, ?, ?)'
        );
        $stmt->execute(['nonce', $nonceHash, $userId, $ip, $expiresAt]);
        return $stmt->rowCount() === 1;
    }

    public static function purgeExpired(): int
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('DELETE FROM `security_records` WHERE `expires_at` IS NOT NULL AND `expires_at` <= UTC_TIMESTAMP() LIMIT 5000');
        $stmt->execute();
        return $stmt->rowCount();
    }
}

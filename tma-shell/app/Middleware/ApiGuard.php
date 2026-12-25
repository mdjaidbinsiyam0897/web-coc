<?php
declare(strict_types=1);

namespace App\Middleware;

use App\Core\Env;
use App\Core\RateLimiter;
use App\Core\Response;
use App\Core\Security;
use App\Models\SecurityModel;
use App\Models\UserModel;

final class ApiGuard
{
    public static function requireAuthenticatedRequest(): array
    {
        $ip = Security::clientIp();
        if (SecurityModel::isIpBlocked($ip)) {
            Response::error('ip_blocked', 'Access temporarily blocked', 403);
        }
        $maxReq = Env::int('RATE_LIMIT_MAX', 60);
        $winSec = Env::int('RATE_LIMIT_WINDOW', 60);
        if (!RateLimiter::hit('api_ip:' . $ip, $maxReq, $winSec)) {
            Security::logEvent('rate_limit_exceeded', ['scope' => 'ip']);
            Response::error('rate_limited', 'Too many requests', 429);
        }

        $rawSession = Security::header('X-Session-Token');
        if ($rawSession === '' && isset($_COOKIE['cob_session'])) {
            $rawSession = trim((string)$_COOKIE['cob_session']);
        }
        $csrf = Security::header('X-CSRF-Token');
        $nonce = Security::header('X-Request-Nonce');
        $reqTs = (int)Security::header('X-Request-Timestamp');

        if ($reqTs <= 0 || abs(time() - $reqTs) > 90) {
            Response::error('invalid_timestamp', 'Request timestamp out of sync', 401);
        }

        $session = SecurityModel::validateSession($rawSession, $csrf, $ip, Security::userAgentHash());
        if (!$session) {
            Response::error('unauthorized', 'Invalid or expired session', 401);
        }

        $userId = (int)$session['user_id'];
        if (!RateLimiter::hit('api_user:' . $userId, $maxReq, $winSec)) {
            Response::error('rate_limited', 'User rate limit exceeded', 429);
        }

        if (!SecurityModel::consumeNonce($nonce, $userId, $ip)) {
            Security::logEvent('nonce_replay', ['user_id' => $userId]);
            Response::error('replay_detected', 'Duplicate or invalid request nonce', 409);
        }

        $user = UserModel::findById($userId);
        if (!$user || (int)$user['status'] !== 1) {
            Response::error('account_disabled', 'Account unavailable', 403);
        }

        UserModel::queueLastSeen($userId);
        return $user;
    }
}

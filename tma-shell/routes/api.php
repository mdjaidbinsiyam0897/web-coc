<?php
declare(strict_types=1);

use App\Controllers\AuthController;
use App\Controllers\CronController;
use App\Controllers\EconomyController;
use App\Controllers\InviteController;
use App\Core\Response;

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$uriPath = parse_url((string)($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
$path = rtrim((string)$uriPath, '/');

if ($path === '/api/cron' && ($method === 'GET' || $method === 'POST')) {
    CronController::run();
}

if ($path === '/api/v1/auth/verify' && $method === 'POST') {
    AuthController::verify();
}

if ($path === '/api/v1/wallet/connect' && $method === 'POST') {
    EconomyController::connectWallet();
}

if ($path === '/api/v1/wallet/swap' && $method === 'POST') {
    EconomyController::swapCpToGram();
}

if ($path === '/api/v1/wallet/withdraw' && $method === 'POST') {
    EconomyController::withdraw();
}

if ($path === '/api/v1/village/sync' && $method === 'POST') {
    EconomyController::syncVillage();
}

if ($path === '/api/v1/invite/prepare' && $method === 'POST') {
    InviteController::prepare();
}

Response::error('not_found', 'Endpoint not found', 404);

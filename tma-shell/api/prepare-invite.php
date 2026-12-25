<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');

$BOT_TOKEN = 'PASTE_YOUR_BOT_TOKEN_HERE';
$BOT_USERNAME = 'CrownAndClansBot';
$APP_URL = 'https://clash-of-clans.sobarpay.co';

$envCandidates = [
    dirname(__DIR__) . '/.env',
    dirname(__DIR__, 2) . '/.env',
];
foreach ($envCandidates as $envPath) {
    if (is_file($envPath) && is_readable($envPath)) {
        $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (is_array($lines)) {
            foreach ($lines as $line) {
                $line = trim($line);
                if ($line === '' || str_starts_with($line, '#') || !str_contains($line, '=')) {
                    continue;
                }
                [$k, $v] = explode('=', $line, 2);
                $k = trim($k);
                $v = trim($v, " \t\n\r\0\x0B\"'");
                if ($k === 'BOT_TOKEN' && $v !== '') {
                    $BOT_TOKEN = $v;
                } elseif ($k === 'BOT_USERNAME' && $v !== '') {
                    $BOT_USERNAME = ltrim($v, '@');
                } elseif ($k === 'APP_URL' && $v !== '') {
                    $APP_URL = rtrim($v, '/');
                }
            }
        }
        break;
    }
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'method_not_allowed']);
    exit;
}

if ($BOT_TOKEN === '' || $BOT_TOKEN === 'PASTE_YOUR_BOT_TOKEN_HERE') {
    http_response_code(503);
    echo json_encode(['ok' => false, 'error' => 'bot_token_not_configured']);
    exit;
}

$raw = file_get_contents('php://input');
$payload = is_string($raw) ? json_decode($raw, true) : null;
$initData = is_array($payload) && isset($payload['initData']) && is_string($payload['initData']) ? $payload['initData'] : '';

if ($initData === '') {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'missing_init_data']);
    exit;
}

parse_str($initData, $params);
if (!isset($params['hash']) || !is_string($params['hash'])) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'missing_hash']);
    exit;
}

$receivedHash = $params['hash'];
unset($params['hash']);
ksort($params);

$checkParts = [];
foreach ($params as $key => $val) {
    $checkParts[] = $key . '=' . $val;
}
$dataCheckString = implode("\n", $checkParts);
$secretKey = hash_hmac('sha256', $BOT_TOKEN, 'WebAppData', true);
$expectedHash = bin2hex(hash_hmac('sha256', $dataCheckString, $secretKey, true));

if (!hash_equals($expectedHash, $receivedHash)) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'invalid_signature']);
    exit;
}

$userJson = isset($params['user']) && is_string($params['user']) ? $params['user'] : '';
$user = json_decode($userJson, true);
$userId = is_array($user) && isset($user['id']) ? (int)$user['id'] : 0;

if ($userId <= 0) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'invalid_user']);
    exit;
}

$inviteUrl = 'https://t.me/' . rawurlencode(ltrim($BOT_USERNAME, '@')) . '?start=ref_' . $userId;
$bannerUrl = rtrim($APP_URL, '/') . '/tma/images/village-hero.jpg';

$caption = "🏰 <b>Build Your Village & Earn GRAM in Crown And Clans!</b>\n\n"
    . "✅ Claim <b>+500 CP & +50 GRAM</b> welcome bonus\n"
    . "⚔️ Raid villages, upgrade your Town Hall & climb Global Wars\n"
    . "💎 Swap Crown Points to GRAM & withdraw to your TON wallet\n\n"
    . "👇 <b>Tap below to join my clan and start playing now!</b>";

$apiPayload = [
    'user_id' => $userId,
    'result' => [
        'type' => 'photo',
        'id' => 'cnc_invite_' . $userId . '_' . time(),
        'photo_url' => $bannerUrl,
        'thumbnail_url' => $bannerUrl,
        'photo_width' => 1200,
        'photo_height' => 675,
        'caption' => $caption,
        'parse_mode' => 'HTML',
        'reply_markup' => [
            'inline_keyboard' => [
                [
                    [
                        'text' => '⚔️ Play Crown And Clans',
                        'url' => $inviteUrl,
                    ],
                ],
            ],
        ],
    ],
    'allow_user_chats' => true,
    'allow_bot_chats' => false,
    'allow_group_chats' => true,
    'allow_channel_chats' => true,
];

$ch = curl_init('https://api.telegram.org/bot' . $BOT_TOKEN . '/savePreparedInlineMessage');
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 12,
    CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
    CURLOPT_POSTFIELDS => json_encode($apiPayload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
]);
$response = curl_exec($ch);
$httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$decoded = is_string($response) ? json_decode($response, true) : null;
if ($httpCode === 200 && is_array($decoded) && !empty($decoded['ok']) && !empty($decoded['result']['id'])) {
    echo json_encode(['ok' => true, 'id' => (string)$decoded['result']['id']]);
    exit;
}

http_response_code(502);
echo json_encode([
    'ok' => false,
    'error' => is_array($decoded) && isset($decoded['description']) ? (string)$decoded['description'] : 'telegram_api_failed',
]);

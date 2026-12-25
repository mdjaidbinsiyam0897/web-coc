<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Response;
use App\Middleware\ApiGuard;
use App\Models\SettingModel;

final class InviteController
{
    public static function prepare(): never
    {
        $user = ApiGuard::requireAuthenticatedRequest();
        $botToken = SettingModel::botToken();
        if ($botToken === '' || str_starts_with($botToken, 'PASTE_')) {
            Response::error('bot_token_missing', 'Bot token not configured', 503);
        }
        $cfg = SettingModel::publicConfig();
        $inviteUrl = 'https://t.me/' . rawurlencode($cfg['bot_username']) . '?start=ref_' . rawurlencode((string)$user['refer_id']);
        $bannerUrl = rtrim($cfg['app_url'], '/') . '/tma/images/village-hero.jpg';

        $caption = "🏰 <b>Build Your Village &amp; Earn GRAM in " . htmlspecialchars($cfg['app_name'], ENT_QUOTES, 'UTF-8') . "!</b>\n\n"
            . "✅ Claim <b>+" . (int)$cfg['referral_bonus_cp'] . " CP &amp; +" . (float)$cfg['referral_bonus_gram'] . " GRAM</b> welcome bonus\n"
            . "⚔️ Raid villages, upgrade your Town Hall &amp; climb Global Wars\n"
            . "💎 Swap Clans Points to GRAM &amp; withdraw to your TON wallet\n\n"
            . "👇 <b>Tap below to join my clan and start playing now!</b>";

        $apiPayload = [
            'user_id' => (int)$user['telegram_id'],
            'result' => [
                'type' => 'photo',
                'id' => 'cob_invite_' . (int)$user['id'] . '_' . time(),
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
                                'text' => '⚔️ Play ' . $cfg['app_name'],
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

        $ch = curl_init('https://api.telegram.org/bot' . $botToken . '/savePreparedInlineMessage');
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS => json_encode($apiPayload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        ]);
        $res = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        $decoded = is_string($res) ? json_decode($res, true) : null;
        if ($code === 200 && is_array($decoded) && !empty($decoded['ok']) && !empty($decoded['result']['id'])) {
            Response::ok(['id' => (string)$decoded['result']['id'], 'invite_url' => $inviteUrl]);
        }
        Response::error('telegram_api_failed', is_array($decoded) && isset($decoded['description']) ? (string)$decoded['description'] : 'Failed to prepare share message', 502);
    }
}

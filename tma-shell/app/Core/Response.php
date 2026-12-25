<?php
declare(strict_types=1);

namespace App\Core;

final class Response
{
    public static function json(array $payload, int $status = 200): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: SAMEORIGIN');
        header('Referrer-Policy: strict-origin-when-cross-origin');
        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    public static function error(string $code, string $message, int $status = 400, array $extra = []): never
    {
        $body = array_merge([
            'ok' => false,
            'error' => $code,
            'message' => $message,
            'server_utc' => gmdate('Y-m-d\TH:i:s\Z'),
        ], $extra);
        self::json($body, $status);
    }

    public static function ok(array $data = [], int $status = 200): never
    {
        $body = array_merge([
            'ok' => true,
            'server_utc' => gmdate('Y-m-d\TH:i:s\Z'),
        ], $data);
        self::json($body, $status);
    }

    public static function readJsonBody(): array
    {
        $raw = file_get_contents('php://input');
        if (!is_string($raw) || trim($raw) === '') {
            return [];
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : [];
    }
}

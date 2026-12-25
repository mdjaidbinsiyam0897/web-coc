<?php
declare(strict_types=1);

namespace App\Core;

final class Env
{
    private static bool $loaded = false;
    private static array $values = [];

    public static function load(string $rootDir): void
    {
        if (self::$loaded) {
            return;
        }
        self::$loaded = true;
        $candidates = [
            $rootDir . '/.env',
            dirname($rootDir) . '/.env',
        ];
        foreach ($candidates as $path) {
            if (!is_file($path) || !is_readable($path)) {
                continue;
            }
            $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
            if (!is_array($lines)) {
                continue;
            }
            foreach ($lines as $line) {
                $line = trim($line);
                if ($line === '' || str_starts_with($line, '#') || !str_contains($line, '=')) {
                    continue;
                }
                [$k, $v] = explode('=', $line, 2);
                $k = trim($k);
                $v = trim($v, " \t\n\r\0\x0B\"'");
                if ($k !== '') {
                    self::$values[$k] = $v;
                }
            }
            break;
        }
        date_default_timezone_set('UTC');
    }

    public static function get(string $key, string $default = ''): string
    {
        if (array_key_exists($key, self::$values)) {
            return (string)self::$values[$key];
        }
        $env = getenv($key);
        if ($env !== false) {
            return (string)$env;
        }
        return $default;
    }

    public static function bool(string $key, bool $default = false): bool
    {
        $val = strtolower(self::get($key, $default ? 'true' : 'false'));
        return in_array($val, ['1', 'true', 'yes', 'on'], true);
    }

    public static function int(string $key, int $default = 0): int
    {
        $val = self::get($key, '');
        return $val === '' ? $default : (int)$val;
    }
}

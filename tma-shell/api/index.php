<?php
declare(strict_types=1);

$rootDir = dirname(__DIR__);

spl_autoload_register(static function (string $class) use ($rootDir): void {
    if (!str_starts_with($class, 'App\\')) {
        return;
    }
    $rel = str_replace('\\', '/', substr($class, 4));
    $file = $rootDir . '/app/' . $rel . '.php';
    if (is_file($file)) {
        require_once $file;
    }
});

App\Core\Env::load($rootDir);

if (App\Core\Env::bool('APP_DEBUG', false)) {
    ini_set('display_errors', '0');
    error_reporting(E_ALL);
} else {
    ini_set('display_errors', '0');
    error_reporting(0);
}

require_once $rootDir . '/routes/api.php';

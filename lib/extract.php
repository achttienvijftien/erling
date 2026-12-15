<?php
/**
 * Prints, as JSON, every Component::render and Component::style call site in a consumer's PHP files, marked and named by the package's own runtime classes.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

use AchttienVijftien\Erling\Extract\ComposerAutoloader;
use AchttienVijftien\Erling\Extract\Extractor;
use PhpParser\ParserFactory;

// The same two namespaces as composer.json: build-only classes in lib/extract/, runtime classes in src/.
const NAMESPACES = [
    'AchttienVijftien\\Erling\\Extract\\' => __DIR__ . '/extract/',
    'AchttienVijftien\\Erling\\'          => __DIR__ . '/../src/',
];

// Warnings go to stderr so stdout stays pure JSON.
ini_set('display_errors', 'stderr');

$root = realpath($argv[1] ?? getcwd());
if ($root === false) {
    fwrite(STDERR, "Scan root does not exist: " . ($argv[1] ?? '') . "\n");
    exit(1);
}

// The parser comes from the consumer's Composer install, or from the one this package sits in.
require __DIR__ . '/extract/ComposerAutoloader.php';
if (!ComposerAutoloader::loadFor(ParserFactory::class, $root, __DIR__)) {
    fwrite(STDERR, "nikic/php-parser is not installed: run composer install (no vendor/autoload.php providing it was found from {$root} or the package).\n");
    exit(1);
}

// Registered after Composer's loader, which puts itself in front too, so the build never mixes in another installed copy of this package.
spl_autoload_register(static function (string $class): void {
    foreach (NAMESPACES as $prefix => $dir) {
        $file = $dir . str_replace('\\', '/', substr($class, strlen($prefix))) . '.php';
        if (str_starts_with($class, $prefix) && is_file($file)) {
            require $file;
            return;
        }
    }
}, true, true);

// Any further arguments are directories under the root to leave unscanned.
[$parts, $errors] = Extractor::extract($root, array_slice($argv, 2));

if ($errors) {
    fwrite(STDERR, implode("\n", $errors) . "\n");
    exit(1);
}

echo json_encode($parts, JSON_THROW_ON_ERROR);

<?php
/**
 * Prints, as JSON, every Component::render and Component::style call site in a consumer's templates, marked and named by the package's own runtime classes.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

use AchttienVijftien\Erling\Extract\ComposerAutoloader;
use AchttienVijftien\Erling\Extract\Extractor;
use AchttienVijftien\Erling\Extract\Templating\Blade;
use AchttienVijftien\Erling\Extract\Templating\Engine;
use AchttienVijftien\Erling\Extract\Templating\Php;
use PhpParser\ParserFactory;

// The same two namespaces as composer.json: build-only classes in lib/extract/, runtime classes in src/.
const NAMESPACES = [
    'AchttienVijftien\\Erling\\Extract\\' => __DIR__ . '/extract/',
    'AchttienVijftien\\Erling\\'          => __DIR__ . '/../src/',
];

// The template languages read without an --engine flag, the most specific file extension first.
const BUILT_IN_ENGINES = [Blade::class, Php::class];

// Warnings go to stderr so stdout stays pure JSON.
ini_set('display_errors', 'stderr');

// The flags, each repeatable, come before the root.
$flags    = getopt('', ['engine:', 'exclude:'], $rootIndex);
$rootFlag = $argv[$rootIndex] ?? getcwd();
$root     = realpath($rootFlag);
if ($root === false) {
    fwrite(STDERR, "Scan root does not exist: {$rootFlag}\n");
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

// An engine of the consumer comes first, so it can also take over a file that a built-in one supports.
$engines = [];
foreach ([...(array) ($flags['engine'] ?? []), ...BUILT_IN_ENGINES] as $class) {
    if (!is_a($class, Engine::class, true)) {
        fwrite(STDERR, "--engine {$class} is not a class that implements " . Engine::class . " and that Composer can load.\n");
        exit(1);
    }
    $engines[] = new $class();
}

[$parts, $errors] = Extractor::extract($root, $engines, (array) ($flags['exclude'] ?? []));

if ($errors) {
    fwrite(STDERR, implode("\n", $errors) . "\n");
    exit(1);
}

echo json_encode($parts, JSON_THROW_ON_ERROR);

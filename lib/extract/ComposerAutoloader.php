<?php
/**
 * Finds the consumer's Composer autoloader, which provides the PHP parser the extractor is built on.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments\Extract;

final class ComposerAutoloader {

    /**
     * Load vendor/autoload.php files from the given directories upwards until the class is available.
     */
    public static function loadFor(string $class, string ...$startDirs): bool {
        foreach ($startDirs as $startDir) {
            foreach (self::above($startDir) as $autoloader) {
                if (is_readable($autoloader)) {
                    require_once $autoloader;
                    if (class_exists($class)) {
                        return true;
                    }
                }
            }
        }

        return false;
    }

    /**
     * Every vendor/autoload.php location from the directory upwards.
     *
     * @return string[]
     */
    private static function above(string $dir): array {
        $candidates = [];

        for (; ; $dir = dirname($dir)) {
            $candidates[] = "{$dir}/vendor/autoload.php";
            if (dirname($dir) === $dir) {
                return $candidates;
            }
        }
    }
}

<?php
/**
 * Lists the files of a consumer that may contain call sites.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling\Extract;

use AchttienVijftien\Erling\Extract\Templating\Engine;
use FilesystemIterator;
use RecursiveCallbackFilterIterator;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use SplFileInfo;

final class SourceFiles {

    private const SKIPPED_DIRECTORIES = ['node_modules', 'vendor'];

    /**
     * Every file under the root that an engine supports, as path => the first engine that does, skipping dependency directories and the excluded ones.
     *
     * @param Engine[] $engines
     * @param string[] $excluded Directories to skip, relative to the root.
     * @return iterable<string, Engine>
     */
    public static function under(string $root, array $engines, array $excluded = []): iterable {
        $excluded    = array_map(fn(string $dir) => trim($dir, '/'), $excluded);
        $directories = new RecursiveCallbackFilterIterator(
            new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS),
            fn(SplFileInfo $file) => !$file->isDir()
                || (!in_array($file->getFilename(), self::SKIPPED_DIRECTORIES, true)
                    && !in_array(substr($file->getPathname(), strlen($root) + 1), $excluded, true))
        );

        foreach (new RecursiveIteratorIterator($directories) as $file) {
            foreach ($engines as $engine) {
                if ($engine->supports($file->getPathname())) {
                    yield $file->getPathname() => $engine;
                    break;
                }
            }
        }
    }
}

<?php
/**
 * Lists the PHP files of a consumer that may contain call sites.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments\Extract;

use FilesystemIterator;
use RecursiveCallbackFilterIterator;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use SplFileInfo;

final class SourceFiles {

    private const SKIPPED_DIRECTORIES = ['node_modules', 'vendor'];

    /**
     * The path of every PHP file under the root, skipping dependency directories and the excluded ones.
     *
     * @param string[] $excluded Directories to skip, relative to the root.
     * @return iterable<string>
     */
    public static function under(string $root, array $excluded = []): iterable {
        $excluded    = array_map(fn(string $dir) => trim($dir, '/'), $excluded);
        $directories = new RecursiveCallbackFilterIterator(
            new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS),
            fn(SplFileInfo $file) => !$file->isDir()
                || (!in_array($file->getFilename(), self::SKIPPED_DIRECTORIES, true)
                    && !in_array(substr($file->getPathname(), strlen($root) + 1), $excluded, true))
        );

        foreach (new RecursiveIteratorIterator($directories) as $file) {
            if ($file->getExtension() === 'php') {
                yield $file->getPathname();
            }
        }
    }
}

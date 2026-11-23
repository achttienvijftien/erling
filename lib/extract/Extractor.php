<?php
/**
 * Collects the fragments of every Component::render call site under a root.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments\Extract;

use PhpParser\ConstExprEvaluationException;
use PhpParser\Error as ParseError;

final class Extractor {

    /**
     * The fragments under the root, and the errors found on the way as "file:line: message" lines.
     *
     * @param string[] $excluded Directories under the root to leave unscanned.
     * @return array{0: array<int, array<string, mixed>>, 1: string[]}
     */
    public static function extract(string $root, array $excluded = []): array {
        $fragments = [];
        $errors    = [];

        foreach (SourceFiles::under($root, $excluded) as $path) {
            $file = substr($path, strlen($root) + 1);

            try {
                $calls = CallFinder::renderCalls(file_get_contents($path));
            } catch (ParseError $error) {
                $errors[] = "{$file}:{$error->getStartLine()}: could not parse the file ({$error->getRawMessage()})";
                continue;
            }

            foreach ($calls as $call) {
                try {
                    // A fragment that several call sites share is listed once, under its name.
                    foreach (Fragments::of($call) as $fragment) {
                        $fragments[$fragment['name']] = $fragment + ['file' => $file, 'line' => $call->getStartLine()];
                    }
                } catch (ConstExprEvaluationException $error) {
                    $line = ($error instanceof Rejected ? $error->sourceLine : null) ?? $call->getStartLine();
                    // php-parser wraps an error raised while computing a literal, and the wrapped one says what went wrong.
                    $cause    = $error->getPrevious()?->getMessage();
                    $errors[] = "{$file}:{$line}: {$error->getMessage()}" . ($cause === null ? '' : " ({$cause})");
                }
            }
        }

        return [array_values($fragments), $errors];
    }
}

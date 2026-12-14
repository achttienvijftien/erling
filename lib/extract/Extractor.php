<?php
/**
 * Collects the parts of every Component::render call site under a root.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling\Extract;

use AchttienVijftien\Erling\Extract\Templating\Blade;
use PhpParser\ConstExprEvaluationException;
use PhpParser\Error as ParseError;

final class Extractor {

    /**
     * The parts under the root, and the errors found on the way as "file:line: message" lines.
     *
     * @param string[] $excluded Directories under the root to leave unscanned.
     * @return array{0: array<int, array<string, mixed>>, 1: string[]}
     */
    public static function extract(string $root, array $excluded = []): array {
        $parts = [];
        $errors    = [];

        foreach (SourceFiles::under($root, $excluded) as $path) {
            $file = substr($path, strlen($root) + 1);

            try {
                $code = file_get_contents($path);
                // A Blade template keeps its PHP in directives, which the parser only reads once they are PHP tags.
                $calls = CallFinder::renderCalls(str_ends_with($file, '.blade.php') ? Blade::toPhp($code) : $code);
            } catch (ParseError $error) {
                $errors[] = "{$file}:{$error->getStartLine()}: could not parse the file ({$error->getRawMessage()})";
                continue;
            }

            foreach ($calls as $call) {
                try {
                    // A part that several call sites share is listed once, under its name.
                    foreach (Parts::of($call) as $part) {
                        $parts[$part['name']] = $part + ['file' => $file, 'line' => $call->getStartLine()];
                    }
                } catch (ConstExprEvaluationException $error) {
                    $line = ($error instanceof Rejected ? $error->sourceLine : null) ?? $call->getStartLine();
                    // php-parser wraps an error raised while computing a literal, and the wrapped one says what went wrong.
                    $cause    = $error->getPrevious()?->getMessage();
                    $errors[] = "{$file}:{$line}: {$error->getMessage()}" . ($cause === null ? '' : " ({$cause})");
                }
            }
        }

        return [array_values($parts), $errors];
    }
}

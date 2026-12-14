<?php
/**
 * Rewrites a Blade template into source the PHP parser can find call sites in.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling\Extract\Templating;

final class Blade {

    /**
     * The template with its @php blocks and @php(...) statements as PHP tags, every line staying where it was.
     */
    public static function toPhp(string $template): string {
        // Blade drops its comments and prints verbatim blocks as text, so a directive in either never runs.
        $template = preg_replace_callback(
            '/\{\{--.*?--\}\}|(?<!@)@verbatim\b.*?@endverbatim\b/s',
            fn(array $inert) => str_repeat("\n", substr_count($inert[0], "\n")),
            $template
        );

        return preg_replace(
            ['/(?<!@)@php[ \t]*(\((?:[^()]++|(?1))*+\))/', '/(?<!@)@php\b/', '/(?<!@)@endphp\b/'],
            ['<?php $1; ?>', '<?php', '?>'],
            $template
        );
    }
}

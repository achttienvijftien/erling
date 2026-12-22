<?php
/**
 * Rewrites a Blade template into source the PHP parser can find call sites in.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling\Extract\Templating;

use AchttienVijftien\Erling\Extract\Rejected;

final class Blade implements Engine {

    /**
     * Whether a file is a Blade template, whose PHP sits in directives that the parser only reads once they are PHP tags.
     */
    public function supports(string $file): bool {
        return str_ends_with($file, '.blade.php');
    }

    /**
     * The template with its @php blocks, @php(...) statements and @use(...) imports as PHP tags, every line staying where it was.
     */
    public function toPhp(string $template): string {
        // Blade drops its comments, and prints verbatim blocks and what an @ escapes as text, so nothing in them runs.
        $template = preg_replace_callback(
            '/\{\{--.*?--\}\}|(?<!@)@verbatim\b.*?@endverbatim\b|@@php\b.*?@@endphp\b|@\{\{.*?\}\}|@\{!!.*?!!\}/s',
            fn(array $inert) => str_repeat("\n", substr_count($inert[0], "\n")),
            $template
        );

        // Laravel takes the class and its alias as two strings, BladeOne what follows "use" in PHP.
        $template = preg_replace_callback(
            '/(?<!@)@use[ \t]*\(([^()]*)\)/',
            fn(array $use) => '<?php use ' . str_replace(['"', "'"], '', preg_replace('/[\'"]\s*,(\s*)[\'"]/', ' as $1', $use[1])) . '; ?>',
            $template
        );

        $php = preg_replace(
            ['/(?<!@)@php[ \t]*(\((?:[^()]++|(?1))*+\))/', '/(?<!@)@php\b/', '/(?<!@)@endphp\b/'],
            ['<?php $1; ?>', '<?php', '?>'],
            $template
        );
        self::refuseUnreadCall($php);

        return $php;
    }

    /**
     * Fail on a Component call left outside PHP, such as in {{ }}, {!! !!} or the arguments of a directive, where the parser never sees it.
     */
    private static function refuseUnreadCall(string $php): void {
        foreach (\PhpToken::tokenize($php) as $token) {
            // ponytail: this compares text, so a call through an import alias passes unseen; parse the echo tags if that turns up.
            if ($token->is(T_INLINE_HTML) && preg_match('/(?:(?<![\w\\\\])|Erling\\\\)Component::(render|style)\s*\(/i', $token->text, $call, PREG_OFFSET_CAPTURE)) {
                $line = $token->line + substr_count($token->text, "\n", 0, $call[0][1]);
                throw new Rejected('Component::' . strtolower($call[1][0]) . '() is called outside a @php block, where the build cannot read it', $line);
            }
        }
    }
}

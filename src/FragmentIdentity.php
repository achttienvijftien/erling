<?php
/**
 * The marking and naming rules by which the build and the runtime agree on the compiled fragment a call site maps to.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments;

use Achttienvijftien\WpFragments\ValueType\HtmlValue;
use Achttienvijftien\WpFragments\ValueType\RawValue;
use Achttienvijftien\WpFragments\ValueType\SlotValue;

/**
 * @internal Used by Component::render() at runtime and by the extractor at build time.
 */
final class FragmentIdentity {

    // The marker prefix of each value type; a bare closure has none.
    private const MARKER_TYPES = [
        HtmlValue::class => 'html:',
        RawValue::class  => 'raw:',
        SlotValue::class => 'slot:',
    ];

    /**
     * Replace closures and value wrappers with path markers, returning the marked props and the path => closure map.
     *
     * @param array<string|int, mixed> $props Props, or a nested part of them.
     * @return array{0: array<string|int, mixed>, 1: array<string, \Closure>}
     */
    public static function mark(array $props, string $prefix = ''): array {
        $dynamic = [];

        foreach ($props as $key => $value) {
            $path = $prefix === '' ? (string) $key : "{$prefix}.{$key}";

            if ($value instanceof \Closure) {
                $props[$key]    = "%%{$path}%%";
                $dynamic[$path] = $value;
            } elseif (is_object($value) && isset(self::MARKER_TYPES[$value::class])) {
                $props[$key]    = '%%' . self::MARKER_TYPES[$value::class] . $path . '%%';
                $dynamic[$path] = $value->closure;
            } elseif (is_array($value)) {
                [$props[$key], $nested] = self::mark($value, $path);
                $dynamic               += $nested;
            }
        }

        return [$props, $dynamic];
    }

    /**
     * The compiled fragment name for a component and its marked props.
     *
     * @param array<string|int, mixed> $markedProps Props as returned by mark().
     */
    public static function name(string $component, array $markedProps): string {
        return strtolower(str_replace(['@', '/'], ['', '-'], $component)) . '-' . substr(md5($component . json_encode($markedProps, JSON_THROW_ON_ERROR)), 0, 8);
    }
}

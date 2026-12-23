<?php
/**
 * The marking and naming rules by which the build and the runtime agree on the compiled part a call site maps to.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling;

use AchttienVijftien\Erling\ValueType\HtmlValue;
use AchttienVijftien\Erling\ValueType\OptionalValue;
use AchttienVijftien\Erling\ValueType\RawValue;
use AchttienVijftien\Erling\ValueType\SlotValue;

/**
 * @internal Used by Component::render() at runtime and by the extractor at build time.
 */
final class PartIdentity {

    // The marker prefix of each value type; a bare closure has none.
    private const MARKER_TYPES = [
        HtmlValue::class => 'html:',
        RawValue::class  => 'raw:',
        SlotValue::class => 'slot:',
    ];

    /**
     * Replace closures and value wrappers with path markers, returning the marked props, in alphabetical order, and the path => closure map.
     *
     * @param array<string|int, mixed> $props Props, or an array nested within them.
     * @return array{0: array<string|int, mixed>, 1: array<string, \Closure>}
     */
    public static function mark(array $props, string $prefix = ''): array {
        $dynamic = [];

        // The order of an element's props means nothing to React, so it must not lead to another part either.
        if ($prefix === '') {
            ksort($props, SORT_STRING);
        }

        foreach ($props as $key => $value) {
            $path = $prefix === '' ? (string) $key : "{$prefix}.{$key}";

            if ($value instanceof OptionalValue) {
                $value = self::filled($value->value);
                if ($value === null) {
                    unset($props[$key]);
                    continue;
                }
            }

            if ($value instanceof \Closure) {
                $props[$key]    = "%%{$path}%%";
                $dynamic[$path] = self::once($value);
            } elseif (is_object($value) && isset(self::MARKER_TYPES[$value::class])) {
                $props[$key]    = '%%' . self::MARKER_TYPES[$value::class] . $path . '%%';
                // A slot prints its markup instead of returning it, so it has to run in every place.
                $dynamic[$path] = $value instanceof SlotValue ? $value->closure : self::once($value->closure);
            } elseif (is_array($value)) {
                if (self::isElementWithProps($value)) {
                    ksort($value[1], SORT_STRING);
                }
                [$props[$key], $nested] = self::mark($value, $path);
                $dynamic               += $nested;
            }
        }

        return [$props, $dynamic];
    }

    /**
     * The closure with its result remembered, because a component can print one prop in several places, such as an id.
     */
    private static function once(\Closure $closure): \Closure {
        return static function () use ($closure, &$result): mixed {
            return ($result ??= [$closure()])[0];
        };
    }

    /**
     * An optional value with the result it was read for remembered, or null when that is empty.
     */
    private static function filled(\Closure|HtmlValue|RawValue $value): \Closure|HtmlValue|RawValue|null {
        $closure = self::once($value instanceof \Closure ? $value : $value->closure);
        if (trim((string) $closure()) === '') {
            return null;
        }

        return $value instanceof \Closure ? $closure : new ($value::class)($closure);
    }

    /**
     * Whether an array is a nested element with props of its own, by the same shape as isDescriptor() in islands/descriptor.js.
     *
     * @param array<string|int, mixed> $value
     */
    private static function isElementWithProps(array $value): bool {
        return array_is_list($value)
            && is_string($value[0] ?? null)
            && str_contains($value[0], '/')
            && is_array($value[1] ?? null)
            && !array_is_list($value[1]);
    }

    /**
     * The compiled part name for a component and its marked props.
     *
     * @param array<string|int, mixed> $markedProps Props as returned by mark().
     */
    public static function name(string $component, array $markedProps): string {
        // json_encode() writes a float with the precision set in php.ini, which can differ between the build and the site.
        array_walk_recursive($markedProps, static function (mixed &$value): void {
            if (is_float($value) && is_finite($value)) {
                $value = sprintf('float:%.*H', -1, $value);
            }
        });

        return strtolower(str_replace(['@', '/'], ['', '-'], $component)) . '-' . substr(md5($component . json_encode($markedProps, JSON_THROW_ON_ERROR)), 0, 8);
    }
}

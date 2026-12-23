<?php
/**
 * Expands props holding enum and when placeholders or optional values into every plain variant the compiler has to build.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling\Extract;

use AchttienVijftien\Erling\ValueType\OptionalValue;

final class Variants {

    /**
     * Every plain variant of a value, with placeholders expanded at any depth.
     *
     * @return array<int, mixed>
     */
    public static function of(mixed $value): array {
        if ($value instanceof EnumPlaceholder) {
            return array_merge(...array_map(self::of(...), $value->values));
        }

        if (!is_array($value)) {
            return [$value];
        }

        // The variants are built item by item: every variant so far, times every alternative for this item.
        $variants = [[]];
        foreach ($value as $key => $item) {
            $next = [];
            foreach ($variants as $variant) {
                foreach (self::alternatives($key, $item) as $entries) {
                    $next[] = self::assign($variant, $entries);
                }
            }
            $variants = $next;
        }

        return $variants;
    }

    /**
     * The alternative sets of entries one array item can contribute: its own key with each variant of its value, its key or nothing for an optional value, or a when group's branches.
     *
     * @return array<int, array<string|int, mixed>>
     */
    private static function alternatives(string|int $key, mixed $item): array {
        if ($item instanceof WhenPlaceholder) {
            return [...self::of($item->then), ...self::of($item->else)];
        }

        if ($item instanceof OptionalValue) {
            if (is_int($key)) {
                throw new Rejected('Component::optional() leaves out a prop, so it cannot be an item of a list');
            }
            return [[$key => $item], []];
        }

        return array_map(fn(mixed $variant) => [$key => $variant], self::of($item));
    }

    /**
     * Assign entries key by key, as PHP does when it spreads an array into a literal.
     *
     * @param array<string|int, mixed> $variant
     * @param array<string|int, mixed> $entries
     * @return array<string|int, mixed>
     */
    private static function assign(array $variant, array $entries): array {
        foreach ($entries as $key => $entry) {
            $variant[$key] = $entry;
        }

        return $variant;
    }
}

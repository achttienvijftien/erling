<?php
/**
 * Rejects props the compiler could not tell apart from markers.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments\Extract;

final class PropsValidator {

    /**
     * Fail on marker-shaped literal text, and on unusual keys leading to a hole.
     */
    public static function validate(array $props): void {
        self::holdsHole($props);
    }

    /**
     * Whether the props hold a hole, checking every value and key on the way.
     */
    private static function holdsHole(array $props): bool {
        $holdsHole = false;

        foreach ($props as $key => $value) {
            if (is_string($value) && preg_match('/%%(html:|raw:|slot:)?[\w.-]+%%/', $value)) {
                throw new Rejected("the text `{$value}` is shaped like a placeholder, which the build reserves for runtime values");
            }

            // Marker paths are built from the keys leading to a hole, so those keys must be unambiguous inside one.
            $leadsToHole = is_object($value) || (is_array($value) && self::holdsHole($value));
            if ($leadsToHole && !preg_match('/^[\w-]+$/', (string) $key)) {
                throw new Rejected("the prop key `{$key}` leads to a runtime value, so it may only contain letters, digits, `_` and `-`");
            }

            $holdsHole = $holdsHole || $leadsToHole;
        }

        return $holdsHole;
    }
}

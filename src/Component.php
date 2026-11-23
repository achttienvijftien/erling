<?php
/**
 * Renders design-system components as build-compiled fragments.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments;

use Achttienvijftien\WpFragments\ValueType\HtmlValue;
use Achttienvijftien\WpFragments\ValueType\RawValue;
use Achttienvijftien\WpFragments\ValueType\SlotValue;

final class Component {

    /**
     * Mark a closure prop as trusted HTML (escaped with wp_kses_post instead of esc_html).
     */
    public static function html(\Closure $closure): HtmlValue {
        return new HtmlValue($closure);
    }

    /**
     * Mark a closure prop as raw markup echoed unescaped — only for build-generated values like Component::icon().
     */
    public static function raw(\Closure $closure): RawValue {
        return new RawValue($closure);
    }

    /**
     * Mark a closure prop as a slot whose closure echoes its own markup, typically nested Component::render calls.
     */
    public static function slot(\Closure $closure): SlotValue {
        return new SlotValue($closure);
    }

    /**
     * A structural prop with a known set of values: the build compiles one fragment per value, and this resolves the current one (first value when out of range).
     *
     * @param array<int, mixed> $values Every possible value, as literals.
     * @param mixed $current The runtime value.
     */
    public static function enum(array $values, mixed $current): mixed {
        return in_array($current, $values, true) ? $current : $values[0];
    }

    /**
     * A group of props that exists in two shapes, spread into the props as ...Component::when(): the build compiles a fragment for each shape, and this picks the current one.
     *
     * @param bool $condition The runtime condition.
     * @param array<string, mixed> $then The props when the condition holds, as literals.
     * @param array<string, mixed> $else The props when it does not.
     * @return array<string, mixed>
     */
    public static function when(bool $condition, array $then, array $else = []): array {
        return $condition ? $then : $else;
    }

    /**
     * The build-generated static markup for an icon, merged across registered locations (earlier locations win).
     */
    public static function icon(string $name): string {
        static $icons = null;

        if ($icons === null) {
            $icons = [];
            foreach (self::locations() as $location) {
                $file = "{$location}/icon-html.php";
                if (is_readable($file)) {
                    $icons += include $file;
                }
            }
        }

        return $icons[$name] ?? '';
    }

    /**
     * Echo a component fragment, resolving the compiled file the build derived from this call site.
     *
     * @param string $component Package-qualified component name ("@scope/package/Component"), as a literal (the build reads it from this call site).
     * @param array<string, mixed> $props Component props as literals; nested elements as ["<package>/<Component>", [props], ...children] descriptors, runtime values in closures (fn() => ...), whose results are HTML-escaped by the fragment — pass untrusted URLs through esc_url_raw() inside the closure.
     */
    public static function render(string $component, array $props = []): void {
        [$props, $dynamic] = FragmentIdentity::mark($props);

        try {
            $name = FragmentIdentity::name($component, $props);
        } catch (\JsonException $error) {
            self::reportOnce("Fragment for {$component} cannot be looked up, because its props cannot be encoded as JSON ({$error->getMessage()}).");
            return;
        }

        foreach (self::locations() as $location) {
            $file = "{$location}/{$name}.php";
            if (is_readable($file)) {
                // The compiled fragment reads $dynamic for its closure props.
                include $file;
                return;
            }
        }

        self::reportOnce("Fragment {$name} ({$component}) has not been built yet — run the wp-fragments compile step.");
    }

    /**
     * Report a fragment that cannot be rendered, once per message per request.
     */
    private static function reportOnce(string $message): void {
        static $reported = [];

        if (isset($reported[$message])) {
            return;
        }
        $reported[$message] = true;

        error_log($message);
        if (defined('WP_DEBUG') && WP_DEBUG) {
            trigger_error(esc_html($message), E_USER_WARNING);
        }
    }

    /**
     * Directories that hold compiled fragments; themes and plugins register theirs via the wp_fragments/locations filter.
     *
     * @return array<int, string>
     */
    private static function locations(): array {
        $defaults = array_values(array_unique([get_stylesheet_directory() . '/parts', get_template_directory() . '/parts']));

        return (array) apply_filters('wp_fragments/locations', $defaults);
    }
}

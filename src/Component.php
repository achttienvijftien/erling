<?php
/**
 * Renders design-system components as build-compiled fragments.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments;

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
     * A structural prop with a known set of values: the build compiles one fragment per value, and this resolves the current one (first value when out of range).
     *
     * @param array<int, mixed> $values Every possible value, as literals.
     * @param mixed $current The runtime value.
     */
    public static function enum(array $values, mixed $current): mixed {
        return in_array($current, $values, true) ? $current : $values[0];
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
        // Must match the marker and name derivation in lib/extract.php.
        $dynamic = [];
        $mark    = function (array $values, string $prefix) use (&$mark, &$dynamic): array {
            foreach ($values as $key => $value) {
                $path = $prefix === '' ? (string) $key : "{$prefix}.{$key}";
                if ($value instanceof \Closure) {
                    $values[$key]   = "%%{$path}%%";
                    $dynamic[$path] = $value;
                } elseif ($value instanceof HtmlValue) {
                    $values[$key]   = "%%html:{$path}%%";
                    $dynamic[$path] = $value->closure;
                } elseif ($value instanceof RawValue) {
                    $values[$key]   = "%%raw:{$path}%%";
                    $dynamic[$path] = $value->closure;
                } elseif (is_array($value)) {
                    $values[$key] = $mark($value, $path);
                }
            }
            return $values;
        };
        $props = $mark($props, '');

        $name = strtolower(str_replace(['@', '/'], ['', '-'], $component)) . '-' . substr(md5($component . json_encode($props)), 0, 8);

        foreach (self::locations() as $location) {
            $file = "{$location}/{$name}.php";
            if (is_readable($file)) {
                // The compiled fragment reads $dynamic for its closure props.
                include $file;
                return;
            }
        }

        if (defined('WP_DEBUG') && WP_DEBUG) {
            trigger_error(esc_html("Fragment {$name} ({$component}) has not been built yet — run the wp-fragments compile step."), E_USER_WARNING);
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

<?php
/**
 * Renders design-system components as build-compiled parts.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling;

use AchttienVijftien\Erling\ValueType\HtmlValue;
use AchttienVijftien\Erling\ValueType\OptionalValue;
use AchttienVijftien\Erling\ValueType\RawValue;
use AchttienVijftien\Erling\ValueType\SlotValue;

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
     * Mark a runtime value as one that can be empty: the build compiles a part with the prop and one without it, and an empty value leaves the prop out.
     *
     * @param \Closure|HtmlValue|RawValue $value The closure, or what html() or raw() returns.
     */
    public static function optional(\Closure|HtmlValue|RawValue $value): OptionalValue {
        return new OptionalValue($value);
    }

    /**
     * A structural prop with a known set of values: the build compiles one part per value, and this resolves the current one (first value when out of range).
     *
     * @param array<int, mixed> $values Every possible value, as literals.
     * @param mixed $current The runtime value.
     */
    public static function enum(array $values, mixed $current): mixed {
        return in_array($current, $values, true) ? $current : $values[0];
    }

    /**
     * A group of props that exists in two shapes, spread into the props as ...Component::when(): the build compiles a part for each shape, and this picks the current one.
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
     * Echo the compiled part of a component, resolving the file the build derived from this call site.
     *
     * @param string $component Package-qualified component name ("@scope/package/Component"), as a literal (the build reads it from this call site).
     * @param array<string, mixed> $props Component props as literals; nested elements as ["<package>/<Component>", [props], ...children] descriptors, runtime values in closures (fn() => ...), whose results the part escapes as text, or as a URL where they are the address in an attribute such as href.
     */
    public static function render(string $component, array $props = []): void {
        [$props, $dynamic] = PartIdentity::mark($props);

        try {
            $name = PartIdentity::name($component, $props);
        } catch (\JsonException $error) {
            self::reportOnce("Part for {$component} cannot be looked up, because its props cannot be encoded as JSON ({$error->getMessage()}).");
            return;
        }

        foreach (self::locations() as $location) {
            $file = "{$location}/{$name}.php";
            if (is_readable($file)) {
                self::enqueueStyle($location, substr($component, 0, (int) strrpos($component, '/')));
                // The compiled part reads $dynamic for its closure props and $location for the stylesheets of nested packages.
                include $file;
                return;
            }
        }

        self::reportOnce("Part {$name} ({$component}) has not been built yet — run the erling compile step.");
    }

    /**
     * Enqueue the stylesheet of a package whose markup is written by hand, such as a package that ships css only.
     *
     * @param string $package Package name, as a literal (the build reads it from this call site).
     * @param string|null $partLocation Directory to look in first, which only compiled parts pass.
     */
    public static function style(string $package, ?string $partLocation = null): void {
        foreach (array_filter([$partLocation, ...self::locations()]) as $location) {
            if (self::enqueueStyle($location, $package)) {
                return;
            }
        }

        self::reportOnce("Stylesheet for {$package} has not been built yet — run the erling compile step.");
    }

    /**
     * A runtime value as JSON for the script of an interactive component, which only compiled parts call.
     *
     * @param string $escaped The value escaped for the markup, so that the browser gets the text and addresses the server prints.
     */
    public static function json(string $escaped): string {
        return (string) json_encode(html_entity_decode($escaped, ENT_QUOTES | ENT_HTML5), JSON_HEX_TAG | JSON_HEX_AMP | JSON_INVALID_UTF8_SUBSTITUTE);
    }

    /**
     * Enqueue the stylesheet the build wrote for a package, and tell whether the location holds one.
     */
    private static function enqueueStyle(string $location, string $package): bool {
        static $versions = [], $firstVersions = [];

        // The build names the stylesheet after the package, see fileNameOf() in lib/compile/descriptors.mjs.
        $name   = str_replace(['@', '/'], ['', '-'], $package);
        $handle = "erling-{$name}";
        $file   = "{$location}/{$name}.css";

        if (!is_readable($file)) {
            return false;
        }

        // A content hash as the version makes browsers refetch the stylesheet only when it changes.
        $version = $versions[$file] ??= substr((string) md5_file($file), 0, 8);

        // Two consumers can ship a package at different versions, and the first one's stylesheet may lack rules the other needs.
        if (($firstVersions[$handle] ??= $version) !== $version) {
            $handle .= "-{$version}";
        }

        if (!wp_style_is($handle)) {
            wp_enqueue_style($handle, self::urlOf($file), [], $version);
        }

        return true;
    }

    /**
     * The URL of a file in a theme or plugin directory.
     */
    private static function urlOf(string $file): string {
        $themes = [get_stylesheet_directory() => get_stylesheet_directory_uri(), get_template_directory() => get_template_directory_uri()];
        foreach ($themes as $directory => $uri) {
            if (str_starts_with($file, "{$directory}/")) {
                return $uri . substr($file, strlen($directory));
            }
        }

        // ponytail: every other location is taken to be a plugin, map more kinds of directory when one comes up.
        return plugins_url(basename($file), $file);
    }

    /**
     * Report a part that cannot be rendered, once per message per request.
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
     * Directories that hold compiled parts; themes and plugins register theirs via the erling/locations filter.
     *
     * @return array<int, string>
     */
    private static function locations(): array {
        $defaults = array_values(array_unique([get_stylesheet_directory() . '/parts', get_template_directory() . '/parts']));

        return (array) apply_filters('erling/locations', $defaults);
    }
}

<?php
/**
 * Runtime round trip: renders the fixture consumer against freshly compiled parts and prints the results as JSON.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

use AchttienVijftien\Erling\Component;
use AchttienVijftien\Erling\PartIdentity;

$tmp    = $argv[1];
$errors = "{$tmp}/error.log";
file_put_contents($errors, '');
ini_set('error_log', $errors);

function get_stylesheet_directory(): string {
    global $tmp;
    return $tmp;
}

function get_template_directory(): string {
    return get_stylesheet_directory();
}

$plugins = [];

function apply_filters(string $hook, mixed $value): mixed {
    global $plugins;
    return [...$value, ...$plugins];
}

function get_theme_file_uri(string $path): string {
    return $path;
}

function get_stylesheet_directory_uri(): string {
    return 'https://theme.test';
}

function get_template_directory_uri(): string {
    return get_stylesheet_directory_uri();
}

$styles = [];

function wp_style_is(string $handle): bool {
    global $styles;
    return in_array($handle, array_column($styles, 0), true);
}

function wp_enqueue_style(string $handle, string $src, array $deps, string $version): void {
    global $styles;
    $styles[] = [$handle, $src, $version];
}

function wp_enqueue_script(mixed ...$args): void {
}

function wp_unique_id(string $prefix = ''): string {
    static $number = 0;
    return $prefix . ++$number;
}

function esc_html(string $text): string {
    // Like WordPress, which leaves entities that are already there alone.
    return htmlspecialchars($text, ENT_QUOTES, 'UTF-8', false);
}

function esc_url(string $url): string {
    return str_starts_with($url, 'javascript:') ? '' : "{$url}#esc_url";
}

function wp_kses_post(string $html): string {
    return "<!--kses-->{$html}";
}

foreach (['ValueType/HtmlValue', 'ValueType/OptionalValue', 'ValueType/RawValue', 'ValueType/SlotValue', 'PartIdentity', 'Component'] as $class) {
    require __DIR__ . "/../src/{$class}.php";
}

function render_consumer(array $attributes): string {
    ob_start();
    include __DIR__ . '/fixture/consumer/template.php';
    return (string) ob_get_clean();
}

$hostile = '"><script>alert(1)</script>';
$result  = [
    'plain'   => render_consumer(['tone' => 'plain', 'title' => 'Hello']),
    'fancy'   => render_consumer(['tone' => 'fancy', 'title' => 'Hello']),
    'bogus'   => render_consumer(['tone' => 'bogus', 'title' => 'Hello']),
    'hostile' => render_consumer(['tone' => 'plain', 'title' => $hostile]),
    'list'    => render_consumer(['items' => ['one', '<b>x</b>', 'three']]),
    'label'   => render_consumer(['label' => 'Hi <there>']),
    'script'  => render_consumer(['url' => 'javascript:alert(1)']),
];
$result['consumerErrors'] = file_get_contents($errors);
$result['styles']         = $styles;

// A stylesheet asked for by itself is enqueued like that of a part, and one that was never built is reported.
file_put_contents("{$tmp}/parts/styled-group.css", '.group{}');
Component::style('@styled/group');
Component::style('@styled/group');
Component::style('@styled/missing');
Component::style('@styled/missing');
$result['ownStyles']      = array_slice($styles, count($result['styles']));
$result['ownStyleErrors'] = file_get_contents($errors);

// Two plugins built the same package, one at the version of the theme and one at another, each with a part of its own.
$plugins = ["{$tmp}/same", "{$tmp}/other"];
foreach (['same' => '.group{}', 'other' => '.group{color:red}'] as $plugin => $css) {
    $props = ['from' => $plugin];
    mkdir("{$tmp}/{$plugin}");
    file_put_contents("{$tmp}/{$plugin}/styled-group.css", $css);
    file_put_contents("{$tmp}/{$plugin}/" . PartIdentity::name('@styled/box/Box', $props) . '.php', "<?php \\AchttienVijftien\\Erling\\Component::style('@styled/group', \$location); ?>");
    $before = count($styles);
    Component::render('@styled/box/Box', $props);
    Component::render('@styled/box/Box', $props);
    $result['pluginStyles'][$plugin] = array_slice($styles, $before);
}
$plugins = [];

// With WP_DEBUG on, a missing part also raises a warning, which is counted here.
define('WP_DEBUG', true);
$warnings = 0;
set_error_handler(function () use (&$warnings): bool {
    $warnings++;
    return true;
}, E_USER_WARNING);

file_put_contents($errors, '');
ob_start();
Component::render('@fixture/ui/Missing', ['children' => 'x']);
Component::render('@fixture/ui/Missing', ['children' => 'x']);
ob_end_clean();
$result['missingErrors']   = file_get_contents($errors);
$result['missingWarnings'] = $warnings;

// A prop with invalid UTF-8 has no part name, which is reported like a missing part.
file_put_contents($errors, '');
Component::render('@fixture/ui/Label', ['children' => "\xB1"]);
$result['unencodableErrors'] = file_get_contents($errors);

echo json_encode($result);

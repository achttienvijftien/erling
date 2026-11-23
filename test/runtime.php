<?php
/**
 * Runtime round trip: renders the fixture consumer against freshly compiled parts and prints the results as JSON.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

use Achttienvijftien\WpFragments\Component;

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

function apply_filters(string $hook, mixed $value): mixed {
    return $value;
}

function get_theme_file_uri(string $path): string {
    return $path;
}

function wp_enqueue_style(mixed ...$args): void {
}

function wp_enqueue_script(mixed ...$args): void {
}

function esc_html(string $text): string {
    return htmlspecialchars($text, ENT_QUOTES);
}

function wp_kses_post(string $html): string {
    return "<!--kses-->{$html}";
}

foreach (['ValueType/HtmlValue', 'ValueType/RawValue', 'ValueType/SlotValue', 'FragmentIdentity', 'Component'] as $class) {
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
];
$result['consumerErrors'] = file_get_contents($errors);

// With WP_DEBUG on, a missing fragment also raises a warning, which is counted here.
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

// A prop with invalid UTF-8 has no fragment name, which is reported like a missing fragment.
file_put_contents($errors, '');
Component::render('@fixture/ui/Label', ['children' => "\xB1"]);
$result['unencodableErrors'] = file_get_contents($errors);

echo json_encode($result);

<?php
/**
 * Fixture call sites covering every value type, enums, descriptors, and an island.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Button', [
    'tone'     => Component::enum(['plain', 'fancy'], $attributes['tone'] ?? 'plain'),
    'title'    => fn() => $attributes['title'] ?? '',
    'children' => [
        ['@fixture/ui/Label', [], Component::html(fn() => '<em>rich</em>')],
        Component::raw(fn() => '<svg></svg>'),
    ],
]);

Component::render('@fixture/ui/Toggle', [
    'children' => 'Open me',
]);

Component::render('@fixture/ui/Wrapper');

Component::render('@fixture/ui/Flagged');

Component::render('@fixture/ui/Printer', ['children' => 'Print']);

Component::render('@fixture/ui/JsxPrinter', ['children' => 'Print']);

$items = $attributes['items'] ?? [];

Component::render('@fixture/ui/List', [
    'children' => Component::slot(function () use ($items) {
        foreach ($items as $item) {
            Component::render('@fixture/ui/Item', ['children' => fn() => $item]);
        }
    }),
]);

Component::render('@fixture/ui/Contact', ['href' => fn() => $attributes['url'] ?? '/contact', 'phone' => fn() => '14 035']);

foreach (['Street', 'City'] as $label) {
    Component::render('@fixture/ui/AutoField', ['children' => fn() => $label]);
}

$fieldNumber = 0;

Component::render('@fixture/ui/Field', [
    'id'       => function () use (&$fieldNumber) {
        return 'field-' . ++$fieldNumber;
    },
    'children' => 'Name',
]);

Component::render('@fixture/ui/Twice', ['children' => Component::slot(fn() => Component::render('@fixture/ui/Label', ['children' => fn() => 'again']))]);

Component::render('@fixture/ui/Tagged', [
    ...Component::when(!empty($attributes['label']), ['aria-label' => fn() => $attributes['label']]),
]);

for ($copy = 0; $copy < 2; $copy++) {
    Component::render('@fixture/ui/Signup', ['children' => 'News']);
}

Component::render('@fixture/ui/Panels', [
    'tabs' => [
        ['label' => fn() => 'Caf&eacute; &amp; "bar" </script>', 'body' => Component::slot(fn() => Component::render('@fixture/ui/Signup', ['children' => fn() => 'Nested']))],
        ['label' => fn() => 'Rich', 'body' => Component::html(fn() => '<em>rich</em>')],
    ],
]);

Component::render('@fixture/ui/Disclosure', [
    'label'    => fn() => 'Details',
    'href'     => fn() => 'javascript:alert(1)',
    'children' => Component::slot(fn() => Component::render('@fixture/ui/Signup', ['children' => fn() => 'Hidden'])),
]);

$timesRead = 0;

Component::render('@fixture/ui/Card', [
    'title' => Component::optional(fn() => $attributes['label'] ?? ''),
    'body'  => Component::optional(Component::html(function () use ($attributes, &$timesRead) {
        $timesRead++;
        return isset($attributes['label']) ? "<em>{$timesRead}</em>" : "\n";
    })),
]);

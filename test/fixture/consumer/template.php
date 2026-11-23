<?php
/**
 * Fixture call sites covering every value type, enums, descriptors, and an island.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

use Achttienvijftien\WpFragments\Component;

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

Component::render('@fixture/ui/Tagged', [
    ...Component::when(!empty($attributes['label']), ['aria-label' => fn() => $attributes['label']]),
]);

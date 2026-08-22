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

<?php
use Achttienvijftien\WpFragments\Component;

Component::render('@fixture/ui/Button', [
    'children' => [
        ['@fixture/ui/Label', ['tone' => Component::enum(['a', 'b', 'c'], $tone)], fn() => $x],
    ],
]);

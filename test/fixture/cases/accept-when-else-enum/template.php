<?php
use Achttienvijftien\WpFragments\Component;

Component::render('@fixture/ui/Button', [
    ...Component::when($loud, ['tone' => Component::enum(['plain', 'fancy'], $tone)], ['tone' => 'quiet']),
    'children' => 'x',
]);

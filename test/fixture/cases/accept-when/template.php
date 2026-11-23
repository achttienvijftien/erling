<?php
use Achttienvijftien\WpFragments\Component;

Component::render('@fixture/ui/Tagged', [
    'id' => 'x',
    ...Component::when($hasLabel, ['aria-label' => fn() => $label]),
    'title' => 'y',
]);

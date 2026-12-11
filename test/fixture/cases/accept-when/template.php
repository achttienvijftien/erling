<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Tagged', [
    'id' => 'x',
    ...Component::when($hasLabel, ['aria-label' => fn() => $label]),
    'title' => 'y',
]);

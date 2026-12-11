<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Label', [
    // it's a comment with an apostrophe
    'children' => fn() => $x,
]);

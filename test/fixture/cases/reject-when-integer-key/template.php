<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Label', [5 => 'a', ...Component::when($more, ['title' => 'x'])]);

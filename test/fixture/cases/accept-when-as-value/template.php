<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Label', ['data' => Component::when($more, ['a' => 'x'])]);

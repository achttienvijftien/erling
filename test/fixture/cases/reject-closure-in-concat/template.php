<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Label', ['children' => 'Hi ' . fn() => $name]);

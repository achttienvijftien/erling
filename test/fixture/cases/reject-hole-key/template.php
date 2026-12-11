<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Tagged', ['has space' => fn() => $label]);

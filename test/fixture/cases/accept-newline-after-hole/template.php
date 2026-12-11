<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Label', ['children' => [fn() => $name, "\nis here"]]);

<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Wrapped', ['children' => Component::slot(fn() => null)]);

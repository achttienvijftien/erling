<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/List', ['children' => Component::slot(fn() => null)]);

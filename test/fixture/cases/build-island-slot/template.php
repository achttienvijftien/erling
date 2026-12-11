<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/SlotIsland', ['children' => Component::slot(fn() => null)]);

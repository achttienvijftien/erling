<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Tagged', ['aria-label' => Component::html(fn() => $label)]);

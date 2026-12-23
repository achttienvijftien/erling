<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Card', ['body' => Component::optional(Component::slot(fn() => print($body)))]);

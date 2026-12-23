<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Card', ['body' => Component::slot(fn() => print($body))]);

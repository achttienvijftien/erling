<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Card', [...Component::when($hasBody, ['body' => [Component::slot(fn() => print($body))]])]);

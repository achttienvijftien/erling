<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Heading', ['title' => fn() => $x]);
Component::render('@fixture/ui/Heading', ['title' => Component::optional(fn() => $x)]);

<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/List', ['children' => [Component::optional(fn() => $x)]]);

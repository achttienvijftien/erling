<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Label', ['children' => [...Component::when($more, ['a', 'b'])]]);

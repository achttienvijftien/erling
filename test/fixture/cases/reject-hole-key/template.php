<?php
use Achttienvijftien\WpFragments\Component;

Component::render('@fixture/ui/Tagged', ['has space' => fn() => $label]);

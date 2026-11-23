<?php
use Achttienvijftien\WpFragments\Component;

Component::render('@fixture/ui/Label', ['children' => 'Hi ' . fn() => $name]);

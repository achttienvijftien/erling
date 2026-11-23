<?php
use Achttienvijftien\WpFragments\Component;

Component::render('@fixture/ui/Label', ['children' => [fn() => $name, "\nis here"]]);

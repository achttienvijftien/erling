<?php
use Achttienvijftien\WpFragments\Component;

Component::render('@fixture/ui/Wrapped', ['children' => Component::slot(fn() => null)]);

<?php
use Achttienvijftien\WpFragments\Component;

Component::render('@fixture/ui/List', ['children' => Component::slot(fn() => null)]);

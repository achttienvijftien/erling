<?php
use Achttienvijftien\WpFragments\Component;

Component::render('@fixture/ui/SlotIsland', ['children' => Component::slot(fn() => null)]);

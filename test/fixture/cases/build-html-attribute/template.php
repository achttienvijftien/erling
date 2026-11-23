<?php
use Achttienvijftien\WpFragments\Component;

Component::render('@fixture/ui/Tagged', ['aria-label' => Component::html(fn() => $label)]);

<?php
use Achttienvijftien\WpFragments\Component;

Component::render('@fixture/ui/Label', ['data' => Component::when($more, ['a' => 'x'])]);

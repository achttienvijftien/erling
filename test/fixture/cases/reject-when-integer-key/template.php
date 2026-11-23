<?php
use Achttienvijftien\WpFragments\Component;

Component::render('@fixture/ui/Label', [5 => 'a', ...Component::when($more, ['title' => 'x'])]);

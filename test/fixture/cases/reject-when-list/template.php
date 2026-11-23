<?php
use Achttienvijftien\WpFragments\Component;

Component::render('@fixture/ui/Label', ['children' => [...Component::when($more, ['a', 'b'])]]);

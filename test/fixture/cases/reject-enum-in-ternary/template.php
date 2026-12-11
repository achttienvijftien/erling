<?php
use AchttienVijftien\Erling\Component;

Component::render('@fixture/ui/Button', ['target' => Component::enum([false, true], $new_tab) ? '_blank' : null]);

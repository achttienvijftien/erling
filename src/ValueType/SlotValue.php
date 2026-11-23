<?php
/**
 * Wraps a closure that echoes its own markup, typically nested Component::render calls.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments\ValueType;

final class SlotValue {

    public function __construct(public readonly \Closure $closure) {
    }
}

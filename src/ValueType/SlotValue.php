<?php
/**
 * Wraps a closure that echoes its own markup, typically nested Component::render calls.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling\ValueType;

final class SlotValue {

    public function __construct(public readonly \Closure $closure) {
    }
}

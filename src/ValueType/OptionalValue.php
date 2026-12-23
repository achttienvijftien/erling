<?php
/**
 * Wraps a runtime value whose prop is left out when the value turns out to be empty.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling\ValueType;

final class OptionalValue {

    public function __construct(public readonly \Closure|HtmlValue|RawValue $value) {
    }
}

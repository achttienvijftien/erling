<?php
/**
 * Wraps a closure whose result is trusted HTML rather than plain text.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling\ValueType;

final class HtmlValue {

    public function __construct(public readonly \Closure $closure) {
    }
}

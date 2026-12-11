<?php
/**
 * Wraps a closure whose result is echoed unescaped — only for build-generated markup.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling\ValueType;

final class RawValue {

    public function __construct(public readonly \Closure $closure) {
    }
}

<?php
/**
 * Wraps a closure whose result is echoed unescaped — only for build-generated markup.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments\ValueType;

final class RawValue {

    public function __construct(public readonly \Closure $closure) {
    }
}

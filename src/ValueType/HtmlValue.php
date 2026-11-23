<?php
/**
 * Wraps a closure whose result is trusted HTML rather than plain text.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments\ValueType;

final class HtmlValue {

    public function __construct(public readonly \Closure $closure) {
    }
}

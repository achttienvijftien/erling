<?php
/**
 * Stands in for a Component::enum() prop until the props are expanded into one variant per value.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments\Extract;

final class EnumPlaceholder {

    /**
     * @param array<int, mixed> $values Every value the enum prop can take.
     */
    public function __construct(public readonly array $values) {
    }
}

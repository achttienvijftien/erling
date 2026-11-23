<?php
/**
 * Stands in for a spread Component::when() group until the props are expanded into one variant per branch.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments\Extract;

final class WhenPlaceholder {

    /**
     * @param array<string, mixed> $then Props when the runtime condition holds.
     * @param array<string, mixed> $else Props when it does not.
     */
    public function __construct(public readonly array $then, public readonly array $else) {
    }
}

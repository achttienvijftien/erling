<?php
/**
 * A template language the extractor can find call sites in.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling\Extract\Templating;

use AchttienVijftien\Erling\Extract\Rejected;

interface Engine {

    /**
     * Whether a file, given by its path, is a template in this language.
     */
    public function supports(string $file): bool;

    /**
     * The template as PHP source that makes the same Component calls, each on the line it has in the template.
     *
     * @throws Rejected When the template holds a call the build cannot read.
     */
    public function toPhp(string $template): string;
}

<?php
/**
 * Plain PHP, which the parser reads as it is.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling\Extract\Templating;

final class Php implements Engine {

    public function supports(string $file): bool {
        return str_ends_with($file, '.php');
    }

    public function toPhp(string $template): string {
        return $template;
    }
}

<?php
/**
 * A call, or an argument of one, that the build cannot use.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling\Extract;

use PhpParser\ConstExprEvaluationException;

final class Rejected extends ConstExprEvaluationException {

    /**
     * @param int|null $sourceLine The line to report when it is narrower than the call's own line.
     */
    public function __construct(string $message, public readonly ?int $sourceLine = null) {
        parent::__construct($message);
    }
}

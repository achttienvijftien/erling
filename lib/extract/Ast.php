<?php
/**
 * Questions the extractor asks about parsed PHP code.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments\Extract;

use Achttienvijftien\WpFragments\Component;
use PhpParser\Node;
use PhpParser\Node\Expr;

final class Ast {

    /**
     * Whether the node is a static call of the given method on the runtime Component class.
     */
    public static function isComponentCall(Node $node, string $method): bool {
        return $node instanceof Expr\StaticCall
            && $node->class instanceof Node\Name
            && $node->class->toString() === Component::class
            && $node->name instanceof Node\Identifier
            && $node->name->toLowerString() === $method;
    }

    /**
     * Whether the node is a closure or arrow function written in place.
     */
    public static function isInlineClosure(Node $node): bool {
        return $node instanceof Expr\Closure || $node instanceof Expr\ArrowFunction;
    }

    /**
     * Whether the call has one of the given numbers of arguments, all plain positional ones.
     */
    public static function hasPlainArgs(Expr\StaticCall $call, int ...$counts): bool {
        if (!in_array(count($call->args), $counts, true)) {
            return false;
        }

        foreach ($call->args as $arg) {
            // A "..." placeholder is not an argument node at all.
            if (!$arg instanceof Node\Arg || $arg->name !== null || $arg->unpack || $arg->byRef) {
                return false;
            }
        }

        return true;
    }

    /**
     * Whether the expression is a whole array value or call argument, rather than an operand of a larger expression.
     */
    public static function standsAlone(Expr $expr): bool {
        $parent = $expr->getAttribute('parent');

        return $parent instanceof Node\Arg || ($parent instanceof Node\ArrayItem && $parent->value === $expr);
    }

    /**
     * Whether the expression is spread (...) into an array literal that also has explicit integer keys.
     */
    public static function isSpreadBesideIntegerKeys(Expr $expr): bool {
        $item = $expr->getAttribute('parent');
        if (!$item instanceof Node\ArrayItem || !$item->unpack) {
            return false;
        }

        foreach ($item->getAttribute('parent')->items as $sibling) {
            if ($sibling->key instanceof Node\Scalar\Int_) {
                return true;
            }
        }

        return false;
    }
}

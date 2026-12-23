<?php
/**
 * Reads the arguments of a Component::render or Component::style call: literals as themselves, runtime values as holes, anything else as an error.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling\Extract;

use AchttienVijftien\Erling\ValueType\HtmlValue;
use AchttienVijftien\Erling\ValueType\OptionalValue;
use AchttienVijftien\Erling\ValueType\RawValue;
use AchttienVijftien\Erling\ValueType\SlotValue;
use PhpParser\ConstExprEvaluator;
use PhpParser\Node\Expr;
use PhpParser\Node\Scalar\String_;
use PhpParser\PrettyPrinter;

final class ArgumentReader {

    // The Component methods that wrap a closure, and the value type the runtime marks each by.
    private const HOLE_TYPES = [
        'html' => HtmlValue::class,
        'raw'  => RawValue::class,
        'slot' => SlotValue::class,
    ];

    /**
     * The component name and props of one render call, with holes and enums still as objects.
     *
     * @return array{0: string, 1: array<string|int, mixed>}
     */
    public static function read(Expr\StaticCall $call): array {
        if (!Ast::hasPlainArgs($call, 1, 2)) {
            throw new Rejected('Component::render() takes the component and an optional props array as plain positional arguments');
        }

        $component = $call->args[0]->value;
        if (!$component instanceof String_ || $component->value === '') {
            throw new Rejected('the component argument must be a string literal such as \'@scope/package/Component\'');
        }

        $props = isset($call->args[1]) ? self::evaluator()->evaluateSilently($call->args[1]->value) : [];
        if (!is_array($props)) {
            throw new Rejected('the props argument must be an array literal');
        }

        return [$component->value, $props];
    }

    /**
     * The package name of one style call.
     */
    public static function readPackage(Expr\StaticCall $call): string {
        $package = Ast::hasPlainArgs($call, 1) ? $call->args[0]->value : null;
        if (!$package instanceof String_ || $package->value === '') {
            throw new Rejected('Component::style() takes the package as one string literal such as \'@scope/package\'');
        }

        return $package->value;
    }

    /**
     * The evaluator for call-site arguments: it computes literals itself and asks standaloneHole() about everything else.
     */
    private static function evaluator(): ConstExprEvaluator {
        static $evaluator = null;

        return $evaluator ??= new ConstExprEvaluator(fn(Expr $expr) => self::standaloneHole($expr));
    }

    /**
     * The hole a non-literal expression stands for, refused inside an operator, which the build would compute on its stand-in object instead of the runtime value.
     */
    private static function standaloneHole(Expr $expr): mixed {
        $hole = self::holeFor($expr);

        if (!Ast::standsAlone($expr)) {
            throw new Rejected("`" . self::codeOf($expr) . "` is part of a larger expression; a runtime value or a Component method such as enum() must stand on its own as a value", $expr->getStartLine());
        }

        return $hole;
    }

    /**
     * What a non-literal expression stands for: a hole as its runtime value type, an enum as a placeholder, or a rejection.
     */
    private static function holeFor(Expr $expr): mixed {
        // A bare closure is a text hole, and what stands in for its value is not empty, so that an optional one is kept.
        if (Ast::isInlineClosure($expr)) {
            return static fn() => 'x';
        }

        foreach (self::HOLE_TYPES as $method => $class) {
            if (Ast::isComponentCall($expr, $method) && Ast::hasPlainArgs($expr, 1) && Ast::isInlineClosure($expr->args[0]->value)) {
                return new $class(static fn() => 'x');
            }
        }

        if (Ast::isComponentCall($expr, 'optional') && Ast::hasPlainArgs($expr, 1)) {
            $value = self::evaluator()->evaluateSilently($expr->args[0]->value);
            if ($value instanceof \Closure || $value instanceof HtmlValue || $value instanceof RawValue) {
                return new OptionalValue($value);
            }
            throw new Rejected('Component::optional() takes an inline closure (fn() => ...), or one in Component::html() or raw()', $expr->getStartLine());
        }

        // Component::enum() lists its values as literals; its second argument is the runtime value and is not read here.
        if (Ast::isComponentCall($expr, 'enum') && Ast::hasPlainArgs($expr, 2)) {
            $values = self::evaluator()->evaluateSilently($expr->args[0]->value);
            if (is_array($values) && $values !== [] && array_is_list($values)) {
                return new EnumPlaceholder($values);
            }
            throw new Rejected('Component::enum() needs a non-empty literal list as its first argument', $expr->getStartLine());
        }

        if (Ast::isComponentCall($expr, 'when') && Ast::hasPlainArgs($expr, 2, 3)) {
            return self::whenGroup($expr);
        }

        throw new Rejected("`" . self::codeOf($expr) . "` is not a literal; runtime values belong in an inline closure (fn() => ...)", $expr->getStartLine());
    }

    /**
     * A Component::when() group as a one-entry array, so that spreading it leaves a placeholder at its position in the props.
     *
     * @return array<string, WhenPlaceholder>
     */
    private static function whenGroup(Expr\StaticCall $call): array {
        static $count = 0;

        // ponytail: php-parser renumbers integer keys before a spread where PHP keeps them, and only this spread is guarded; evaluate array items here once literal spreads need it too.
        if (Ast::isSpreadBesideIntegerKeys($call)) {
            throw new Rejected('Component::when() cannot be spread into an array that also has explicit integer keys', $call->getStartLine());
        }

        // The first argument is the runtime condition and is not read here.
        $then = self::evaluator()->evaluateSilently($call->args[1]->value);
        $else = isset($call->args[2]) ? self::evaluator()->evaluateSilently($call->args[2]->value) : [];

        foreach ([$then, $else] as $branch) {
            if (!is_array($branch) || array_filter(array_keys($branch), is_int(...)) !== []) {
                throw new Rejected('Component::when() takes one or two props arrays with named keys', $call->getStartLine());
            }
        }

        return ['%when:' . $count++ . '%' => new WhenPlaceholder($then, $else)];
    }

    /**
     * The expression as PHP source, for error messages.
     */
    private static function codeOf(Expr $expr): string {
        return (new PrettyPrinter\Standard())->prettyPrintExpr($expr);
    }
}

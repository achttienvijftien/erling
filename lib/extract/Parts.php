<?php
/**
 * Turns one Component::render call into the parts the compiler has to build.
 *
 * @package AchttienVijftien\Erling
 */

declare(strict_types=1);

namespace AchttienVijftien\Erling\Extract;

use AchttienVijftien\Erling\PartIdentity;
use JsonException;
use PhpParser\Node\Expr;

final class Parts {

    /**
     * The parts of one render call: one per variant of its props, marked and named exactly as the runtime will.
     *
     * @return array<int, array{name: string, component: string, props: array<string|int, mixed>}>
     */
    public static function of(Expr\StaticCall $call): array {
        [$component, $props] = ArgumentReader::read($call);

        $parts = [];
        foreach (Variants::of($props) as $variant) {
            PropsValidator::validate($variant);

            $marked = PartIdentity::mark($variant)[0];

            try {
                $name = PartIdentity::name($component, $marked);
            } catch (JsonException $error) {
                throw new Rejected("the props cannot be encoded as JSON ({$error->getMessage()})");
            }

            $parts[] = ['name' => $name, 'component' => $component, 'props' => $marked];
        }

        return $parts;
    }
}

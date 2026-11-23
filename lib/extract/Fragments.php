<?php
/**
 * Turns one Component::render call into the fragments the compiler has to build.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments\Extract;

use Achttienvijftien\WpFragments\FragmentIdentity;
use JsonException;
use PhpParser\Node\Expr;

final class Fragments {

    /**
     * The fragments of one render call: one per variant of its props, marked and named exactly as the runtime will.
     *
     * @return array<int, array{name: string, component: string, props: array<string|int, mixed>}>
     */
    public static function of(Expr\StaticCall $call): array {
        [$component, $props] = ArgumentReader::read($call);

        $fragments = [];
        foreach (Variants::of($props) as $variant) {
            PropsValidator::validate($variant);

            $marked = FragmentIdentity::mark($variant)[0];

            try {
                $name = FragmentIdentity::name($component, $marked);
            } catch (JsonException $error) {
                throw new Rejected("the props cannot be encoded as JSON ({$error->getMessage()})");
            }

            $fragments[] = ['name' => $name, 'component' => $component, 'props' => $marked];
        }

        return $fragments;
    }
}

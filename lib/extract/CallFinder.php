<?php
/**
 * Finds Component::render calls in PHP source.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

namespace Achttienvijftien\WpFragments\Extract;

use PhpParser\Node;
use PhpParser\Node\Expr;
use PhpParser\NodeFinder;
use PhpParser\NodeTraverser;
use PhpParser\NodeVisitor\NameResolver;
use PhpParser\NodeVisitor\ParentConnectingVisitor;
use PhpParser\ParserFactory;

final class CallFinder {

    /**
     * Every Component::render call in the source, in source order, with class names resolved through the file's imports.
     *
     * @return Expr\StaticCall[]
     */
    public static function renderCalls(string $code): array {
        // Parsing is the slow part, so source that never mentions the method name is skipped.
        if (stripos($code, 'render') === false) {
            return [];
        }

        $statements = (new ParserFactory())->createForNewestSupportedVersion()->parse($code);
        // Every node learns its parent, which is how Ast tells where an expression sits.
        $resolved   = (new NodeTraverser(new NameResolver(), new ParentConnectingVisitor()))->traverse($statements);

        return (new NodeFinder())->find($resolved, fn(Node $node) => Ast::isComponentCall($node, 'render'));
    }
}

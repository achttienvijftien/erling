<?php
/**
 * Prints, as JSON, every Component::render call site in a consumer's PHP files.
 *
 * The component and props arguments must be literals (runtime values belong in
 * closures); the fragment name is derived from both so the Component class resolves
 * the same file at runtime.
 *
 * @package Achttienvijftien\WpFragments
 */

declare(strict_types=1);

// Closure creation can warn about undefined captures; keep stdout as pure JSON.
ini_set('display_errors', 'stderr');

const CALL = 'Component::render(';

/**
 * Marks a value produced by the call-site stub of Component::html().
 */
final class HtmlStub {
}

/**
 * Marks a value produced by the call-site stub of Component::raw().
 */
final class RawStub {
}

/**
 * Carries the possible values of a Component::enum() prop for expansion.
 */
final class EnumStub {

    public function __construct(public readonly array $values) {
    }
}

/**
 * Call-site stub so props literals using the runtime Component API evaluate here.
 */
final class Component {

    public static function html(Closure $closure): HtmlStub {
        return new HtmlStub();
    }

    public static function raw(Closure $closure): RawStub {
        return new RawStub();
    }

    public static function enum(array $values, mixed $current = null): EnumStub {
        return new EnumStub($values);
    }
}

/**
 * Replace closures and typed value wrappers with path-based markers, recursively.
 */
function mark_dynamic(array $values, string $prefix = ''): array {
    foreach ($values as $key => $value) {
        $path = $prefix === '' ? (string) $key : "{$prefix}.{$key}";
        if ($value instanceof Closure) {
            $values[$key] = "%%{$path}%%";
        } elseif ($value instanceof HtmlStub) {
            $values[$key] = "%%html:{$path}%%";
        } elseif ($value instanceof RawStub) {
            $values[$key] = "%%raw:{$path}%%";
        } elseif (is_array($value)) {
            $values[$key] = mark_dynamic($value, $path);
        }
    }
    return $values;
}

/**
 * Return the index of the closing quote, skipping escaped characters.
 */
function find_string_end(string $code, int $start, string $quote): int {
    for ($i = $start + 1, $length = strlen($code); $i < $length; $i++) {
        if ($code[$i] === '\\') {
            $i++;
        } elseif ($code[$i] === $quote) {
            return $i;
        }
    }

    throw new RuntimeException('Unterminated string');
}

/**
 * Split the call's argument source into top-level segments, respecting strings and nesting.
 *
 * @return string[]
 */
function split_args(string $code, int $start): array {
    $depth    = 0;
    $current  = '';
    $segments = [];

    for ($i = $start, $length = strlen($code); $i < $length; $i++) {
        $char = $code[$i];

        if ($char === "'" || $char === '"') {
            $end      = find_string_end($code, $i, $char);
            $current .= substr($code, $i, $end - $i + 1);
            $i        = $end;
            continue;
        }

        if ($char === ')' && $depth === 0) {
            $segments[] = trim($current);
            return $segments;
        }

        if ($char === '(' || $char === '[' || $char === '{') {
            $depth++;
        } elseif ($char === ')' || $char === ']' || $char === '}') {
            $depth--;
        } elseif ($char === ',' && $depth === 0) {
            $segments[] = trim($current);
            $current    = '';
            continue;
        }

        $current .= $char;
    }

    throw new RuntimeException('Unbalanced call');
}

$root      = rtrim($argv[1] ?? getcwd(), '/');
$fragments = [];
$files     = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS));

foreach ($files as $file) {
    $path = $file->getPathname();

    if ($file->getExtension() !== 'php' || preg_match('#/(node_modules|vendor)/#', $path)) {
        continue;
    }

    $code   = file_get_contents($path);
    $offset = 0;

    while (($position = strpos($code, CALL, $offset)) !== false) {
        $offset = $position + strlen(CALL);

        try {
            $arguments = split_args($code, $offset);

            // A prop assigned from a variable evaluates to null here and silently loses its marker; closures must be inline.
            if (isset($arguments[1]) && preg_match('/[\'"\]]\s*=>\s*\$/', $arguments[1])) {
                throw new RuntimeException('a prop is assigned from a variable — write the closure inline');
            }

            $component = eval("return {$arguments[0]};");
            $props     = isset($arguments[1]) ? eval("return {$arguments[1]};") : [];

            if (!is_string($component) || $component === '') {
                throw new RuntimeException('the component argument must be a non-empty string literal');
            }
            if (count($arguments) > 2) {
                throw new RuntimeException("unexpected extra argument \"{$arguments[2]}\"");
            }
        } catch (Throwable $error) {
            fwrite(STDERR, sprintf(
                "%s: could not read the component and props arguments (%s); both must be literals — wrap runtime values in closures (fn() => ...).\n",
                substr($path, strlen($root) + 1),
                $error->getMessage()
            ));
            exit(1);
        }

        // Must match the marker and name derivation in the Component class (src/Component.php).
        $props = mark_dynamic($props);

        // Expand enum props into every combination; each compiles as if written literally.
        $combinations = [$props];
        foreach ($props as $key => $value) {
            if ($value instanceof EnumStub) {
                $expanded = [];
                foreach ($combinations as $combination) {
                    foreach ($value->values as $enumValue) {
                        $combination[$key] = $enumValue;
                        $expanded[]        = $combination;
                    }
                }
                $combinations = $expanded;
            }
        }

        foreach ($combinations as $combination) {
            $name = strtolower(str_replace(['@', '/'], ['', '-'], $component)) . '-' . substr(md5($component . json_encode($combination)), 0, 8);

            $fragments[$name] = [
                'name'      => $name,
                'component' => $component,
                'props'     => $combination,
                'file'      => substr($path, strlen($root) + 1),
            ];
        }
    }
}

echo json_encode(array_values($fragments));

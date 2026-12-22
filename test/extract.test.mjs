import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert';

const pkgDir = fileURLToPath(new URL('..', import.meta.url));
const cli = join(pkgDir, 'bin/cli.mjs');

// A scan root outside the package holding the given files, as relative path → content; removed after the tests.
const temporaryRoots = [];
after(() => temporaryRoots.forEach((root) => rmSync(root, { recursive: true, force: true })));
const temporaryRoot = (files) => {
    const root = mkdtempSync(join(tmpdir(), 'erling-'));
    temporaryRoots.push(root);
    for (const [path, content] of Object.entries(files)) {
        mkdirSync(join(root, path, '..'), { recursive: true });
        writeFileSync(join(root, path), content);
    }
    return root;
};
const template = (call) => `<?php\nuse AchttienVijftien\\Erling\\Component;\n\n${call}\n`;

// The Composer autoloader that provides the parser, found from the package upwards as the extractor does.
const parserAutoloader = () => {
    for (let dir = pkgDir; dir !== dirname(dir); dir = dirname(dir)) {
        if (existsSync(join(dir, 'vendor/autoload.php'))) {
            return join(dir, 'vendor/autoload.php');
        }
    }
    throw new Error('No vendor/autoload.php was found above the package.');
};

const extract = (name) => {
    const run = spawnSync('php', [join(pkgDir, 'lib/extract.php'), join(pkgDir, 'test/fixture/cases', name)], { encoding: 'utf8' });
    return { ...run, parts: run.status === 0 ? JSON.parse(run.stdout) : null };
};

describe('extract rejects', () => {
    // Case directory → text the error must contain.
    const cases = {
        variable: 'inline closure',
        concat: 'inline closure',
        interpolated: 'inline closure',
        'function-call': 'inline closure',
        'list-variable': 'inline closure',
        'non-string-component': 'must be a string literal',
        'third-argument': 'plain positional arguments',
        'placeholder-argument': 'plain positional arguments',
        'invalid-utf8': 'cannot be encoded as JSON',
        'marker-literal': 'shaped like a placeholder',
        'hole-key': 'may only contain letters',
        'when-list': 'props arrays with named keys',
        'when-integer-key': 'explicit integer keys',
        'enum-in-ternary': 'must stand on its own',
        'closure-in-concat': 'must stand on its own',
        'evaluation-error': 'Modulo by zero',
        'style-variable': 'one string literal',
    };

    for (const [name, explanation] of Object.entries(cases)) {
        it(name, () => {
            const run = extract(`reject-${name}`);
            assert.strictEqual(run.status, 1);
            assert.match(run.stderr, /^template\.php:\d+: /);
            assert(run.stderr.includes(explanation), run.stderr);
            assert.strictEqual(run.stdout, '');
        });
    }
});

describe('extract accepts', () => {
    // Case directory → number of parts it must yield.
    const cases = { 'trailing-comma': 1, 'uppercase-method': 1, 'aliased-import': 1, 'fully-qualified': 1, 'comment-apostrophe': 1, 'commented-out': 0, 'other-class': 0, 'nested-enum': 3, 'hyphenated-key': 1, slot: 1, 'when-as-value': 2 };

    for (const [name, count] of Object.entries(cases)) {
        it(name, () => {
            const run = extract(`accept-${name}`);
            assert.strictEqual(run.status, 0, run.stderr);
            assert.strictEqual(run.parts.length, count);
            run.parts.forEach((f) => assert.strictEqual(typeof f.line, 'number'));
        });
    }

    it('leaves an excluded directory unscanned', () => {
        const root = join(pkgDir, 'test/fixture/cases/accept-excluded-dir');
        const all = JSON.parse(spawnSync('php', [join(pkgDir, 'lib/extract.php'), root], { encoding: 'utf8' }).stdout);
        const kept = JSON.parse(spawnSync('php', [join(pkgDir, 'lib/extract.php'), root, 'build/'], { encoding: 'utf8' }).stdout);
        assert.deepStrictEqual(all.map((f) => f.file).sort(), ['build/template.php', 'template.php']);
        assert.deepStrictEqual(kept.map((f) => f.file), ['template.php']);
    });

    it('accepts an excluded directory written with ./ and refuses one outside the root', () => {
        const root = join(pkgDir, 'test/fixture/cases/accept-excluded-dir');
        const kept = spawnSync('node', [cli, 'extract', '--root', root, '--exclude', './build'], { encoding: 'utf8' });
        assert.deepStrictEqual(JSON.parse(kept.stdout).map((f) => f.file), ['template.php']);

        const outside = spawnSync('node', [cli, 'extract', '--root', root, '--exclude', '../accept-slot'], { encoding: 'utf8' });
        assert.strictEqual(outside.status, 1);
        assert.match(outside.stderr, /^erling: --exclude \.\.\/accept-slot is not a directory under the root/);
    });

    it('reads the @php directives of a Blade template, at their own lines', () => {
        const run = extract('accept-blade');
        assert.strictEqual(run.status, 0, run.stderr);
        assert.deepStrictEqual(run.parts.map((f) => [f.file, f.line, f.props.children]), [
            ['template.blade.php', 16, 'block'],
            ['template.blade.php', 19, 'statement'],
        ]);
    });

    // One Blade template, extracted.
    const extractBlade = (blade) => spawnSync('php', [join(pkgDir, 'lib/extract.php'), temporaryRoot({ 'template.blade.php': blade })], { encoding: 'utf8' });

    it('reads an @use import, as Laravel and as BladeOne write it', () => {
        const imports = {
            "@use('AchttienVijftien\\Erling\\Component')": 'Component',
            "@use('AchttienVijftien\\Erling\\Component', 'Part')": 'Part',
            "@use('AchttienVijftien\\Erling\\{Component, PartIdentity}')": 'Component',
            '@use(AchttienVijftien\\Erling\\Component)': 'Component',
            '@use(App\\User, AchttienVijftien\\Erling\\Component)': 'Component',
        };
        for (const [line, name] of Object.entries(imports)) {
            const run = extractBlade(`${line}\n@php ${name}::render('@fixture/ui/Label'); @endphp\n`);
            assert.strictEqual(run.status, 0, run.stderr);
            assert.deepStrictEqual(JSON.parse(run.stdout).map((f) => f.line), [2], line);
        }
    });

    it('refuses a call that Blade runs outside a @php block, naming its line', () => {
        const calls = {
            "{!! Component::render('@fixture/ui/Label') !!}": 'Component::render()',
            "{{ \\AchttienVijftien\\Erling\\Component::render('@fixture/ui/Label') }}": 'Component::render()',
            "@include('card', ['label' => Component::render('@fixture/ui/Label')])": 'Component::render()',
            "{!! Component::style('@fixture/ui') !!}": 'Component::style()',
        };
        for (const [call, method] of Object.entries(calls)) {
            const run = extractBlade(`@use(AchttienVijftien\\Erling\\Component)\n<div>\n\t<p>x</p>${call}\n</div>\n`);
            assert.strictEqual(run.status, 1, call);
            assert(run.stderr.startsWith(`template.blade.php:3: ${method} is called outside a @php block`), run.stderr);
        }
    });

    it('leaves a call alone that is on another class or that Blade does not run', () => {
        const run = extractBlade(
            "{!! App\\Component::render('x') !!}\n{!! WebComponent::render('x') !!}\n{{-- {!! Component::render('x') !!} --}}\n@verbatim {!! Component::render('x') !!} @endverbatim\n@{{ Component::render('x') }}\n@{!! Component::render('x') !!}\n"
        );
        assert.strictEqual(run.status, 0, run.stderr);
        assert.deepStrictEqual(JSON.parse(run.stdout), []);
    });

    it('lists the stylesheet a Component::style call asks for, once per package', () => {
        const run = extract('accept-style');
        assert.strictEqual(run.status, 0, run.stderr);
        assert.deepStrictEqual(run.parts, [{ style: '@fixture/ui', file: 'template.php', line: 5 }]);
    });

    it('leaves the parts an earlier compile wrote unread', () => {
        const run = extract('accept-generated-part');
        assert.strictEqual(run.status, 0, run.stderr);
        assert.deepStrictEqual(run.parts, []);
    });

    it('reads more than a megabyte of call sites', () => {
        // Four enums of eight long values give 4096 parts of some 400 bytes each.
        const values = Array.from({ length: 8 }, (_, i) => `'${String(i).repeat(40)}'`).join(', ');
        const props = ['a', 'b', 'c', 'd'].map((key) => `'${key}' => Component::enum([${values}], $${key})`).join(', ');
        const root = temporaryRoot({ 'template.php': template(`Component::render('@fixture/ui/Label', [${props}]);`) });

        const run = spawnSync('node', [cli, 'extract', '--root', root], { encoding: 'utf8', maxBuffer: Infinity });
        assert.strictEqual(run.status, 0, run.stderr);
        assert(run.stdout.length > 1024 * 1024);
        assert.strictEqual(JSON.parse(run.stdout).length, 4096);
    });

    it('loads its own classes when the consumer has another copy installed', () => {
        // The consumer's autoloader stands in for a second copy: it provides the parser and registers itself in front, as Composer does.
        const otherCopy = `<?php
require '${parserAutoloader()}';
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'AchttienVijftien\\\\Erling\\\\')) {
        fwrite(STDERR, "{$class} was loaded from the other copy\\n");
        exit(3);
    }
}, true, true);
`;
        const root = temporaryRoot({
            'vendor/autoload.php': otherCopy,
            'template.php': template("Component::render('@fixture/ui/Label', ['children' => 'x']);"),
        });

        const run = spawnSync('php', [join(pkgDir, 'lib/extract.php'), root], { encoding: 'utf8' });
        assert.strictEqual(run.status, 0, run.stderr);
        assert.strictEqual(JSON.parse(run.stdout).length, 1);
    });

    it('compiles a when group as one part per shape', () => {
        const shapes = extract('accept-when').parts.map((f) => Object.keys(f.props));
        assert.deepStrictEqual(shapes, [['aria-label', 'id', 'title'], ['id', 'title']]);
    });

    // The parts of several calls in one template.
    const partsOf = (...calls) => {
        const root = temporaryRoot({ 'template.php': template(calls.join('\n')) });
        const run = spawnSync('php', [join(pkgDir, 'lib/extract.php'), root], { encoding: 'utf8' });
        assert.strictEqual(run.status, 0, run.stderr);
        return JSON.parse(run.stdout);
    };

    it('gives the same props one part, whatever order they are written in', () => {
        const parts = partsOf(
            "Component::render('@fixture/ui/Button', ['tone' => 'fancy', 'title' => fn() => $a, 'children' => [['@fixture/ui/Label', ['id' => 'x', 'tone' => 'a'], 'text']]]);",
            "Component::render('@fixture/ui/Button', ['children' => [['@fixture/ui/Label', ['tone' => 'a', 'id' => 'x'], 'text']], 'title' => fn() => $a, 'tone' => 'fancy']);"
        );
        assert.strictEqual(parts.length, 1);
    });

    // Sites hold parts compiled earlier, so a patch release that names one differently makes it disappear there: change these names only in a new minor version.
    it('names the parts as every release of this minor version does', () => {
        const names = partsOf(
            "Component::render('@fixture/ui/Label');",
            "Component::render('plain-package/Label', ['text' => 'é </b>', 'count' => 2, 'ratio' => 0.5, 'on' => true, 'none' => null, 'style' => ['margin' => '0']]);",
            "Component::render('@fixture/ui/Label', ['title' => fn() => $a, 'html' => Component::html(fn() => $b), 'raw' => Component::raw(fn() => $c), 'slot' => Component::slot(fn() => print($d))]);",
            "Component::render('@fixture/ui/Button', ['tone' => Component::enum(['plain', 'fancy'], $tone), 'children' => [['@fixture/ui/Label', ['tone' => 'a', 'id' => 'x'], fn() => $e]]]);"
        ).map((f) => f.name);
        assert.deepStrictEqual(names, [
            'fixture-ui-label-f36ac3eb',
            'plain-package-label-c8c9e903',
            'fixture-ui-label-3ea4bac1',
            'fixture-ui-button-3e4a7200',
            'fixture-ui-button-4829936f',
        ]);
    });

    it('names a part with a decimal number the same whatever precision PHP writes floats with', () => {
        const root = temporaryRoot({ 'template.php': template("Component::render('@fixture/ui/Label', ['ratio' => 0.1, 'style' => ['opacity' => 0.7]]);") });
        const partWith = (precision) => JSON.parse(spawnSync('php', ['-d', `serialize_precision=${precision}`, join(pkgDir, 'lib/extract.php'), root], { encoding: 'utf8' }).stdout)[0];
        assert.strictEqual(partWith(17).name, partWith(-1).name);
        // The build still gets the number itself, which React treats differently from a text.
        assert.deepStrictEqual(partWith(17).props, { ratio: 0.1, style: { opacity: 0.7 } });
    });

    it('keeps the order of children and of nested data, where it has a meaning', () => {
        const parts = partsOf(
            "Component::render('@fixture/ui/Label', ['style' => ['marginTop' => '1px', 'margin' => '0']]);",
            "Component::render('@fixture/ui/Label', ['style' => ['margin' => '0', 'marginTop' => '1px']]);",
            "Component::render('@fixture/ui/Label', ['children' => ['b', 'a']]);",
            "Component::render('@fixture/ui/Label', ['children' => ['a', 'b']]);"
        );
        assert.strictEqual(parts.length, 4);
        assert.deepStrictEqual(Object.keys(parts[0].props.style), ['marginTop', 'margin']);
    });

    it('expands an enum only inside its own when branch', () => {
        const tones = extract('accept-when-else-enum').parts.map((f) => f.props.tone);
        assert.deepStrictEqual(tones, ['plain', 'fancy', 'quiet']);
    });

    it('marks a slot', () => {
        assert.strictEqual(extract('accept-slot').parts[0].props.children, '%%slot:children%%');
    });

    it('keeps hyphenated prop keys in markers', () => {
        assert.strictEqual(extract('accept-hyphenated-key').parts[0].props['aria-label'], '%%aria-label%%');
    });

    it('expands a nested enum into one part per value', () => {
        const tones = extract('accept-nested-enum').parts.map((f) => f.props.children[0][1].tone);
        assert.deepStrictEqual(tones, ['a', 'b', 'c']);
    });
});

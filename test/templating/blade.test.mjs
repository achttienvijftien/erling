import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import assert from 'node:assert';

import { extract, pkgDir, temporaryRoot } from '../extractor.mjs';

describe('the Blade engine', () => {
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
});

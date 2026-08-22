#!/usr/bin/env node
/**
 * Package self-test: compiles the fixture consumer and asserts extraction, enum
 * expansion, escaping per value type, CSS assembly, and island detection.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert';

const pkgDir = fileURLToPath(new URL('..', import.meta.url));
const fixture = join(pkgDir, 'test/fixture/consumer');
const tmp = join(pkgDir, 'test/tmp');
rmSync(tmp, { recursive: true, force: true });

execFileSync(
    'node',
    [
        join(pkgDir, 'bin/cli.mjs'),
        'compile',
        '--root', fixture,
        '--parts', join(tmp, 'parts'),
        '--modules', pkgDir,
        '--entry', join(tmp, 'islands.entry.js'),
    ],
    { stdio: 'inherit' }
);

const parts = readdirSync(join(tmp, 'parts'));

// Enum expansion: two Button fragments (plain/fancy) + one Toggle island.
assert.strictEqual(parts.filter((f) => f.startsWith('fixture-ui-button-') && f.endsWith('.php')).length, 2, 'enum expanded to two button fragments');
assert.strictEqual(parts.filter((f) => f.startsWith('fixture-ui-toggle-')).length, 1, 'toggle fragment compiled');
assert(parts.includes('fixture-ui.css'), 'package css assembled');

const button = readFileSync(join(tmp, 'parts', parts.find((f) => f.startsWith('fixture-ui-button-'))), 'utf8');
assert(button.includes("esc_html((string) $dynamic['title']())"), 'plain closure escaped with esc_html');
assert(button.includes("wp_kses_post((string) $dynamic['children.0.2']())"), 'html value escaped with wp_kses_post');
assert(button.includes("<?php echo (string) $dynamic['children.1'](); ?>"), 'raw value echoed unescaped');
assert(!/%%(html:|raw:)?[\w.]+%%/.test(button), 'no marker left unsubstituted');
assert(button.includes('ui-label'), 'descriptor child rendered');
assert(!button.includes('data-island'), 'stateless component is not an island');

const toggle = readFileSync(join(tmp, 'parts', parts.find((f) => f.startsWith('fixture-ui-toggle-'))), 'utf8');
assert(toggle.includes('data-island="@fixture/ui/Toggle"'), 'stateful component detected as island');
assert(toggle.includes('<script type="application/json">'), 'island carries inline props script');
assert(toggle.includes("wp_enqueue_script('fragment-islands')"), 'island enqueues the runtime');

const entry = readFileSync(join(tmp, 'islands.entry.js'), 'utf8');
assert(entry.includes("from '@fixture/ui'"), 'islands entry imports the island package');
assert(entry.includes('mountIslands({'), 'islands entry mounts through the package runtime');

const css = readFileSync(join(tmp, 'parts', 'fixture-ui.css'), 'utf8');
assert(css.includes('.ui-button'), 'css collected from the package export');

console.log('wp-fragments package test: all assertions passed');

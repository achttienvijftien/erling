import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert';

import { JSDOM } from 'jsdom';

import { MARKERS } from '../lib/compile/holes.mjs';

const pkgDir = fileURLToPath(new URL('..', import.meta.url));
const cli = join(pkgDir, 'bin/cli.mjs');
const fixture = join(pkgDir, 'test/fixture/consumer');
const tmp = join(pkgDir, 'test/tmp');
let parts, result;

// The compiled fixture part whose file name starts with the prefix.
const part = (prefix) => readFileSync(join(tmp, 'parts', parts.find((f) => f.startsWith(prefix))), 'utf8');

// Compile one case directory under test/fixture/cases, returning the finished process.
const compileCase = (name, partsDir = join(tmp, 'case-parts', name)) =>
    spawnSync('node', [cli, 'compile', '--root', join(pkgDir, 'test/fixture/cases', name), '--parts', partsDir, '--modules', pkgDir], { encoding: 'utf8' });

before(() => {
    rmSync(tmp, { recursive: true, force: true });
    execFileSync('node', [cli, 'compile', '--root', fixture, '--parts', join(tmp, 'parts'), '--modules', pkgDir, '--entry', join(tmp, 'new/islands.entry.js')], { stdio: 'inherit' });
    parts = readdirSync(join(tmp, 'parts'));
    result = JSON.parse(execFileSync('php', [join(pkgDir, 'test/runtime.php'), tmp], { encoding: 'utf8' }));
});

describe('compile', () => {
    it('expands the enum and compiles the island', () => {
        assert.strictEqual(parts.filter((f) => f.startsWith('fixture-ui-button-') && f.endsWith('.php')).length, 2);
        assert.strictEqual(parts.filter((f) => f.startsWith('fixture-ui-toggle-')).length, 1);
        assert(parts.includes('fixture-ui.css'));
    });

    it('escapes per value type', () => {
        const button = part('fixture-ui-button-');
        assert(button.includes("esc_html((string) $dynamic['title']())"));
        assert(button.includes("wp_kses_post((string) $dynamic['children.0.2']())"));
        assert(button.includes("<?php echo (string) $dynamic['children.1'](); ?>"));
        assert.strictEqual(button.match(MARKERS), null, 'no marker left unsubstituted');
        assert(button.includes('ui-label'));
        assert(!button.includes('data-island'));
    });

    it('detects islands', () => {
        const toggle = part('fixture-ui-toggle-');
        assert(toggle.includes('data-island="@fixture/ui/Toggle"'));
        assert(toggle.includes('<script type="application/json">'));
        assert(toggle.includes("wp_enqueue_script('erling-islands')"));

        const entry = readFileSync(join(tmp, 'new/islands.entry.js'), 'utf8');
        assert(entry.includes("from '@fixture/ui'"));
        assert(entry.includes('mountIslands({'));
    });

    it('keeps React imports in the generated entry, not in the browser runtime', () => {
        const entry = readFileSync(join(tmp, 'new/islands.entry.js'), 'utf8');
        assert(entry.includes("import { hydrateRoot } from 'react-dom/client';"));
        assert(entry.includes('}, { createElement, hydrateRoot });'));
        assert(entry.includes("import { mountIslands } from '../../../islands/mount.js';"), 'the runtime comes from where this package is, which Composer decides');
        assert(!/^import .* from '[^.]/m.test(readFileSync(join(pkgDir, 'islands/mount.js'), 'utf8')), 'mount.js imports no packages');
    });

    it('detects state held in a child component or a custom hook', () => {
        assert(part('fixture-ui-wrapper-').includes('data-island="@fixture/ui/Wrapper"'));
        assert(part('fixture-ui-flagged-').includes('data-island="@fixture/ui/Flagged"'));
        assert(!part('fixture-ui-list-').includes('data-island'));
        assert(!part('fixture-ui-button-').includes('data-island'));
    });

    it('detects an event handler on a DOM element without any state', () => {
        assert(part('fixture-ui-printer-').includes('data-island="@fixture/ui/Printer"'));
        assert(part('fixture-ui-jsxprinter-').includes('data-island="@fixture/ui/JsxPrinter"'));
    });

    it('compiles a slot as a bare call', () => {
        const list = part('fixture-ui-list-');
        assert(list.includes("<?php $dynamic['children'](); ?>"));
        assert(!/echo[^;]*\$dynamic\['children'\]/.test(list));
    });

    it('assembles the package css', () => {
        assert(readFileSync(join(tmp, 'parts', 'fixture-ui.css'), 'utf8').includes('.ui-button'));
    });
});

describe('build-time checks', () => {
    // What the build must refuse, as [description, case directory, text the error must name].
    const rejected = [
        ['a prop the component transforms', 'build-transformed-prop', 'title'],
        ['a prop the component trims', 'build-trimmed-value', 'surrounding spaces'],
        ['markup that disappears when a value is empty', 'build-empty-value', 'Component::optional()'],
        ['a slot whose wrapper disappears when it prints nothing', 'build-empty-slot', '[Component::slot(…)]'],
        ['a value that can be empty in one of the calls that share a part', 'build-empty-beside-optional', 'Component::optional()'],
        ['markup that depends on a value being a URL', 'build-url-value', 'href'],
        ['a slot whose parent wraps each child', 'build-wrapped-slot', 'children'],
        ['markup containing a PHP open tag', 'build-php-tag', '<?'],
        ['a component that throws while rendering', 'build-render-throws', 'could not be rendered'],
        ['a component the package does not export', 'build-unknown-export', 'is not exported by @fixture/ui'],
        ['an html value where only a string can go', 'build-html-attribute', 'only a string can go'],
        ['a component that alters the id it makes', 'build-altered-id', 'useId()'],
    ];
    for (const [description, name, named] of rejected) {
        it(`rejects ${description}`, () => {
            const result = compileCase(name);
            assert.notStrictEqual(result.status, 0);
            assert.match(result.stderr, /template\.php:4: /);
            assert(result.stderr.includes(named), result.stderr);
        });
    }

    it('accepts per-child wrapping of a text hole', () => {
        assert.strictEqual(compileCase('accept-wrapped-text').status, 0);
    });

    for (const name of ['accept-optional', 'accept-slot-in-array']) {
        it(name.replaceAll('-', ' '), () => {
            const result = compileCase(name);
            assert.strictEqual(result.status, 0, result.stderr);
        });
    }

    it('compiles a hyphenated key', () => {
        const result = compileCase('accept-hyphenated-attr');
        assert.strictEqual(result.status, 0, result.stderr);
        const dir = join(tmp, 'case-parts/accept-hyphenated-attr');
        const php = readFileSync(join(dir, readdirSync(dir).find((f) => f.startsWith('fixture-ui-tagged-'))), 'utf8');
        assert(php.includes(`aria-label="<?php echo esc_html((string) $dynamic['aria-label']()); ?>"`));
    });

    it('removes stale generated files only', () => {
        const dir = join(tmp, 'stale-parts');
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'stale.php'), '<?php\n// Generated by erling compile — do not edit.\n?>\n');
        writeFileSync(join(dir, 'stale.css'), '/* Generated by erling compile — do not edit. */\n.x{}\n');
        writeFileSync(join(dir, 'own.php'), '<?php\n// mine\n');
        writeFileSync(join(dir, 'icon-html.php'), '<?php\n// Generated by erling icons — do not edit.\n');
        const result = compileCase('accept-slot', dir);
        assert.strictEqual(result.status, 0);
        assert(result.stdout.includes('stale.php removed') && result.stdout.includes('stale.css removed'), result.stdout);
        const left = readdirSync(dir);
        assert(!left.includes('stale.php') && !left.includes('stale.css'));
        assert(left.includes('own.php') && left.includes('icon-html.php'));
        assert(readFileSync(join(dir, 'fixture-ui.css'), 'utf8').startsWith('/* Generated by erling compile'));
    });

    it('leaves compiled files in place when it finds no call sites', () => {
        const dir = join(tmp, 'kept-parts');
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'earlier.php'), '<?php\n// Generated by erling compile — do not edit.\n?>\n');
        const result = compileCase('accept-commented-out', dir);
        assert.strictEqual(result.status, 0, result.stderr);
        assert.match(result.stderr, /no Component::render call sites found/);
        assert(readdirSync(dir).includes('earlier.php'));
    });

    it('keeps a line break that follows a hole', () => {
        assert.strictEqual(compileCase('accept-newline-after-hole').status, 0);
        const dir = join(tmp, 'case-parts/accept-newline-after-hole');
        const file = join(dir, readdirSync(dir).find((f) => f.endsWith('.php')));
        const stubs = 'function wp_enqueue_style() {} function get_theme_file_uri($p) { return $p; } function esc_html($t) { return $t; }';
        const output = execFileSync('php', ['-r', `${stubs} $dynamic = ['children.0' => fn() => 'Dennis']; include $argv[1];`, file], { encoding: 'utf8' });
        assert(output.includes('Dennis\nis here'), output);
    });

    it('warns once about a package without css', () => {
        const base = join(tmp, 'nocss');
        const pkg = join(base, 'node_modules/@nocss/ui');
        mkdirSync(pkg, { recursive: true });
        mkdirSync(join(base, 'root'), { recursive: true });
        writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@nocss/ui', main: 'index.js' }));
        writeFileSync(join(pkg, 'index.js'), "exports.Box = () => require('react').createElement('div');\n");
        writeFileSync(join(base, 'root/template.php'), "<?php\nuse AchttienVijftien\\Erling\\Component;\n\nComponent::render('@nocss/ui/Box', []);\nComponent::render('@nocss/ui/Box', ['a' => 1]);\n");
        const result = spawnSync('node', [cli, 'compile', '--root', join(base, 'root'), '--parts', join(base, 'parts'), '--modules', base], { encoding: 'utf8', env: { ...process.env, NODE_PATH: join(pkgDir, 'node_modules') } });
        assert.strictEqual(result.status, 0, result.stderr);
        assert.strictEqual(result.stderr.match(/@nocss\/ui/g).length, 1);

        // A package without css gets no stylesheet file and no enqueue line.
        const files = readdirSync(join(base, 'parts'));
        assert(!files.some((file) => file.endsWith('.css')));
        assert(!readFileSync(join(base, 'parts', files[0]), 'utf8').includes('wp_enqueue_style'));
    });

    // Compile a consumer made up on the spot, from the files of its packages and the calls its template makes.
    const compileConsumer = (name, packages, calls) => {
        const base = join(tmp, name);
        for (const [pkg, files] of Object.entries(packages)) {
            mkdirSync(join(base, 'node_modules', pkg), { recursive: true });
            for (const [file, content] of Object.entries({ 'package.json': JSON.stringify({ name: pkg, main: 'index.js' }), ...files })) {
                mkdirSync(join(base, 'node_modules', pkg, file, '..'), { recursive: true });
                writeFileSync(join(base, 'node_modules', pkg, file), content);
            }
        }
        mkdirSync(join(base, 'root'), { recursive: true });
        writeFileSync(join(base, 'root/template.php'), `<?php\nuse AchttienVijftien\\Erling\\Component;\n\n${calls.join('\n')}\n`);
        const result = spawnSync('node', [cli, 'compile', '--root', join(base, 'root'), '--parts', join(base, 'parts'), '--modules', base], { encoding: 'utf8', env: { ...process.env, NODE_PATH: join(pkgDir, 'node_modules') } });
        // A stylesheet is returned without its "generated" header line, a part by the start of its file name.
        const partsDir = join(base, 'parts');
        const part = (prefix) => readFileSync(join(partsDir, readdirSync(partsDir).find((file) => file.startsWith(prefix))), 'utf8');
        return { result, part, css: (file) => readFileSync(join(partsDir, file), 'utf8').split('\n').slice(1).join('\n') };
    };
    const element = "() => require('react').createElement('i')";

    it("takes a package's styles from what its scripts add to the document, loading every package on its own", () => {
        // Bundlers that inline css into JavaScript add it to the page like this when the script loads.
        const adds = (css) => `if (typeof document !== 'undefined') { const style = document.createElement('style'); style.nonce = window.NONCE; document.head.appendChild(style); style.appendChild(document.createTextNode('${css}')); }\n`;
        const { result, css } = compileConsumer('injects', {
            '@injects/link': { 'index.js': `${adds('.link{}.base-link{}')}exports.Link = ${element};\n`, 'index.css': '.link{}\n' },
            '@injects/card': {
                'package.json': JSON.stringify({ name: '@injects/card', main: 'index.js', dependencies: { '@injects/link': '*' } }),
                'index.js': `require('@injects/link');\n${adds('.card{}')}exports.Card = ${element};\n`,
                'index.css': '.card{}\n',
            },
        }, ["Component::render('@injects/card/Card', []);", "Component::render('@injects/link/Link', []);"]);
        assert.strictEqual(result.status, 0, result.stderr);

        // The rule that only the script holds is there, the dependency comes first, and no css file is added on top.
        assert.strictEqual(css('injects-card.css'), '.link{}.base-link{}\n.card{}\n');
        assert.strictEqual(css('injects-link.css'), '.link{}.base-link{}\n');
    });

    it('uses the css files of a package that cannot be loaded with a document', () => {
        const { result, css } = compileConsumer('breaks', {
            '@breaks/ui': { 'index.js': `if (typeof document !== 'undefined') { document.nope(); }\nexports.Box = ${element};\n`, 'index.css': '.box{}\n' },
        }, ["Component::render('@breaks/ui/Box', []);"]);
        assert.strictEqual(result.status, 0, result.stderr);
        assert.match(result.stderr, /@breaks\/ui could not be loaded .*document\.nope is not a function.*css files/);
        assert.strictEqual(css('breaks-ui.css').trim(), '.box{}');
    });

    it('takes the css of a package without css of its own from the css package it depends on', () => {
        const { result, css } = compileConsumer('pair', {
            '@pair/heading-react': {
                'package.json': JSON.stringify({ name: '@pair/heading-react', main: 'index.js', dependencies: { '@pair/heading-css': '*' } }),
                'index.js': `exports.Heading = ${element};\n`,
            },
            '@pair/heading-css': { 'heading.css': '.heading{}\n' },
        }, ["Component::render('@pair/heading-react/Heading', []);"]);
        assert.strictEqual(result.status, 0, result.stderr);
        assert.strictEqual(result.stderr, '');
        assert.strictEqual(css('pair-heading-react.css').trim(), '.heading{}');
    });

    it('takes the css a package names in its package.json, wherever that file is', () => {
        const manifest = (name, more) => ({ 'package.json': JSON.stringify({ name, ...more }) });
        const { result, css } = compileConsumer('named', {
            '@named/field-react': { ...manifest('@named/field-react', { main: 'index.js', dependencies: { '@named/field-css': '*' } }), 'index.js': `exports.Field = ${element};\n` },
            '@named/field-css': { ...manifest('@named/field-css', { main: 'build/all.css' }), 'build/all.css': '.field{}\n' },
            '@named/styled': { ...manifest('@named/styled', { main: 'index.js', style: './build/own.css' }), 'index.js': `exports.Box = ${element};\n`, 'build/own.css': '.own{}\n', 'index.css': '.other{}\n' },
        }, ["Component::render('@named/field-react/Field', []);", "Component::render('@named/styled/Box', []);"]);
        assert.strictEqual(result.status, 0, result.stderr);
        assert.strictEqual(result.stderr, '');
        assert.strictEqual(css('named-field-react.css').trim(), '.field{}');
        assert.strictEqual(css('named-styled.css').trim(), '.own{}');
    });

    it('has a part that uses an icon ask for the icons stylesheet at runtime, so it loads from wherever the part lives', () => {
        const { result, part, css } = compileConsumer('iconic', {
            '@iconic/ui': { 'index.js': "exports.Box = ({ children }) => require('react').createElement('div', null, children);\n", 'index.css': '.box{}\n' },
            '@iconic/icons': { 'index.js': "exports.StarIcon = () => require('react').createElement('svg');\n", 'index.css': '.icon{}\n' },
        }, ["Component::render('@iconic/ui/Box', ['children' => 'StarIcon']);"]);
        assert.strictEqual(result.status, 0, result.stderr);
        assert.strictEqual(css('iconic-icons.css').trim(), '.icon{}');

        const php = part('iconic-ui-box-');
        assert(php.includes("\\AchttienVijftien\\Erling\\Component::style('@iconic/icons', $location);"), php);
        assert(!php.includes('get_theme_file_uri'), php);
    });

    it('has a part ask for the stylesheet of every package nested in it, once', () => {
        const box = "exports.Box = ({ children }) => require('react').createElement('div', null, children);\n";
        const { result, part, css } = compileConsumer('nested', {
            '@nested/outer': { 'index.js': box, 'index.css': '.outer{}\n' },
            '@nested/inner': { 'index.js': box, 'index.css': '.inner{}\n' },
            '@nested/deep': { 'index.js': box, 'index.css': '.deep{}\n' },
        }, ["Component::render('@nested/outer/Box', ['children' => [['@nested/inner/Box', [], ['@nested/deep/Box', [], 'x']], ['@nested/deep/Box', [], 'y'], ['@nested/outer/Box', [], 'z']]]);"]);
        assert.strictEqual(result.status, 0, result.stderr);
        assert.strictEqual(css('nested-inner.css').trim(), '.inner{}');
        assert.strictEqual(css('nested-deep.css').trim(), '.deep{}');

        // Component::render() enqueues the stylesheet of the outer package itself.
        const asked = [...part('nested-outer-box-').matchAll(/Component::style\('([^']+)', \$location\);/g)].map(([, pkg]) => pkg);
        assert.deepStrictEqual(asked, ['@nested/inner', '@nested/deep']);
    });

    it('writes the stylesheet a Component::style call asks for, also for a package without a script', () => {
        const { result, css } = compileConsumer('styled', { '@styled/group': { 'index.css': '.group{}\n' } }, ["Component::style('@styled/group');"]);
        assert.strictEqual(result.status, 0, result.stderr);
        assert.strictEqual(result.stderr, '');
        assert.strictEqual(css('styled-group.css').trim(), '.group{}');
    });

    it('rejects a Component::style call for a package without css', () => {
        const { result } = compileConsumer('unstyled', { '@unstyled/group': {} }, ["Component::style('@unstyled/group');"]);
        assert.notStrictEqual(result.status, 0);
        assert.match(result.stderr, /template\.php:4: @unstyled\/group has no css/);
    });
});

describe('runtime round trip', () => {
    it('finds the compiled part for every call site', () => {
        assert.strictEqual(result.consumerErrors, '');
        assert.match(result.plain, /ui-button--plain/);
        assert.match(result.plain, /data-island="@fixture\/ui\/Toggle"/);
    });

    it('enqueues the package stylesheet once, from the location that holds the part', () => {
        assert.strictEqual(result.styles.length, 1);
        const [handle, url, version] = result.styles[0];
        assert.deepStrictEqual([handle, url], ['erling-fixture-ui', 'https://theme.test/parts/fixture-ui.css']);
        assert.match(version, /^[0-9a-f]{8}$/);
    });

    it('enqueues a stylesheet asked for by itself once, and reports one that was not built', () => {
        assert.deepStrictEqual(result.ownStyles.map(([handle, url]) => [handle, url]), [['erling-styled-group', 'https://theme.test/parts/styled-group.css']]);
        assert.strictEqual(result.ownStyleErrors.trim().split('\n').length, 1);
        assert.match(result.ownStyleErrors, /Stylesheet for @styled\/missing has not been built yet/);
    });

    it('enqueues another version of a stylesheet next to the first, and the same version only once', () => {
        assert.deepStrictEqual(result.pluginStyles.same, []);
        const [[handle, url, version], ...rest] = result.pluginStyles.other;
        assert.deepStrictEqual([handle, url, rest], [`erling-styled-group-${version}`, 'https://theme.test/other/styled-group.css', []]);
    });

    it('escapes text, filters html and leaves raw untouched', () => {
        assert(result.hostile.includes('title="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"'));
        assert(!result.hostile.includes('<script>alert'));
        assert(result.plain.includes('<!--kses--><em>rich</em>'));
        assert(result.plain.includes('<svg></svg>'));
    });

    it('escapes a value as a URL where it is the address, and as text everywhere else', () => {
        assert(result.plain.includes('<a href="/contact#esc_url" title="/contact">/contact</a><a href="tel:14 035">call</a>'), result.plain);
        assert(result.script.includes('<a href="" title="javascript:alert(1)">javascript:alert(1)</a>'), result.script);
    });

    it('resolves each enum value to its own part', () => {
        assert.match(result.fancy, /ui-button--fancy/);
        assert.match(result.bogus, /ui-button--plain/);
    });

    it('renders a slot of nested parts in order, escaping each item', () => {
        const html = result.list.replaceAll('\n', '');
        assert.strictEqual(html.match(/<li class="ui-item">/g).length, 3);
        assert(html.includes('<ul class="ui-list"><li class="ui-item">one</li><li class="ui-item">&lt;b&gt;x&lt;/b&gt;</li><li class="ui-item">three</li></ul>'));
    });

    it('gives every rendered copy of a component an id of its own', () => {
        const fields = [...result.plain.matchAll(/<label for="([^"]+)">(\w+)<\/label><input id="([^"]+)" aria-describedby="([^"]+)"\/><p id="([^"]+)">/g)].map((match) => match.slice(1));
        assert.deepStrictEqual(fields.map(([id, label]) => [label, id, id, `${id}-hint`, `${id}-hint`]), fields.map(([id, label, ...others]) => [label, id, ...others]));
        assert.deepStrictEqual(fields.map(([, label]) => label), ['Street', 'City']);
        assert.notStrictEqual(fields[0][0], fields[1][0]);
        assert.match(fields[0][0], /^erling-\d+$/);
    });

    it('prints one value wherever a component repeats a prop', () => {
        assert(result.plain.includes('<label for="field-1">Name</label><input id="field-1"/>'), result.plain);
    });

    it('prints a slot in full wherever a component repeats it', () => {
        assert.strictEqual(result.plain.match(/<p><span class="ui-label">again<\/span>\s*<\/p>/g)?.length, 2, result.plain);
    });

    it('picks the shape of a when group at runtime', () => {
        assert(result.label.includes('<span aria-label="Hi &lt;there&gt;">x</span>'));
        assert(result.plain.includes('<span>x</span>'));
    });

    it('leaves out an optional prop when its value is empty', () => {
        const section = (html) => html.match(/<section>.*?<\/section>/s)[0].replaceAll('\n', '');
        assert.strictEqual(section(result.plain), '<section></section>');
        assert.strictEqual(section(result.label), '<section><h2>Hi &lt;there&gt;</h2><div class="ui-card"><!--kses--><em>1</em><hr/><!--kses--><em>1</em></div></section>');
    });

    it('reports a missing part once, in the log and as a debug warning', () => {
        assert.strictEqual(result.missingErrors.trim().split('\n').length, 1);
        assert.match(result.missingErrors, /fixture-ui-missing-[0-9a-f]{8}/);
        assert.strictEqual(result.missingWarnings, 1);
    });

    it('reports props that cannot be encoded instead of throwing', () => {
        assert.match(result.unencodableErrors, /@fixture\/ui\/Label cannot be looked up, because its props cannot be encoded as JSON/);
    });
});

describe('islands in the browser', () => {
    let act, ticked, elements;
    const logged = [];
    const signup = (text) => [...document.querySelectorAll('.ui-signup')].filter((element) => element.textContent.startsWith(text));
    const click = (element) => act(async () => element.click());

    before(async () => {
        const { window } = new JSDOM(result.plain);
        Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
        globalThis.navigator ??= window.navigator;

        // React looks for a browser when it is imported, so that waits until there is one.
        const react = await import('react');
        const { hydrateRoot } = await import('react-dom/client');
        const { mountIslands } = await import('../islands/mount.js');
        act = react.act;

        // A visitor ticks a box before the script runs.
        ticked = signup('News')[0].querySelector('input');
        ticked.checked = true;
        elements = [...document.querySelectorAll('[data-island] *:not(script, template)')];

        const original = console.error;
        console.error = (...args) => logged.push(args);
        await act(async () => mountIslands({ '@fixture/ui': await import('@fixture/ui') }, { createElement: react.createElement, hydrateRoot }));
        console.error = original;
    });

    it('takes over the markup of the server, including what a visitor already did in it', async () => {
        // A random UUID differs in the browser by nature, and React then keeps the one of the server.
        const isId = (attribute) => ['id', 'aria-controls'].includes(attribute);
        // React 18 logs one attribute, React 19 a diff of all of them.
        const isRandomId = ([message, attribute, diff]) =>
            message.includes('Prop `%s` did not match')
                ? isId(attribute)
                : message.startsWith('A tree hydrated but some attributes') && [...diff.matchAll(/^[+-]\s+([\w-]+)=/gm)].every(([, name]) => isId(name));
        assert.deepStrictEqual(logged.filter((args) => !isRandomId(args)), []);
        assert.deepStrictEqual(elements.filter((element) => !element.isConnected).map((element) => element.outerHTML), [], 'the elements are the same ones');
        assert.strictEqual(ticked.checked, true);

        const [first, second] = signup('News');
        assert.notStrictEqual(first.querySelector('input').id, second.querySelector('input').id);
        assert.strictEqual(second.querySelector('label').htmlFor, second.querySelector('input').id);
        await click(second.querySelector('input'));
        assert.deepStrictEqual([first.textContent, second.textContent], ['News changed 0', 'News changed 1']);
    });

    it('gives a component its runtime values, as the text the server shows', async () => {
        const [first, second] = document.querySelectorAll('.ui-panels > button');
        const panels = [...document.querySelectorAll('.ui-panels > div')];
        await click(second);
        assert.deepStrictEqual([first.textContent, second.textContent], ['Caf\u00e9 & "bar" </script>', 'Rich']);
        assert.deepStrictEqual(panels.map((panel) => panel.hidden), [true, false]);
        assert.deepStrictEqual(panels.map((panel) => panel.id), [first, second].map((button) => button.getAttribute('aria-controls')));
        assert.strictEqual(panels[1].querySelector('em').textContent, 'rich');
        assert.match(panels[0].id, /^erling-\d+$/);
    });

    it('keeps an island inside the content of another one working', async () => {
        const [nested] = signup('Nested');
        await click(nested.querySelector('input'));
        assert.strictEqual(nested.textContent, 'Nested changed 1');
    });

    it('shows content that was not on the page yet each time it opens, with the islands in it', async () => {
        const button = document.querySelector('.ui-disclosure button');
        assert.deepStrictEqual(signup('Hidden'), []);
        await click(button);
        await click(signup('Hidden')[0].querySelector('input'));
        await click(button);
        assert.deepStrictEqual(signup('Hidden'), []);
        await click(button);
        assert.strictEqual(signup('Hidden')[0].textContent, 'Hidden changed 1');
    });

    it('hands the browser no address the server would not print', () => {
        assert.strictEqual(document.querySelector('.ui-disclosure a').getAttribute('href'), '');
    });
});

/**
 * Compile every Component::render call site in a consumer's PHP into self-contained
 * parts/<name>.php fragments, with per-package CSS and interactive islands detected
 * from the component packages themselves.
 *
 * Flags: --root <dir> (scan root, default cwd) --parts <dir> (default <root>/parts)
 *        --modules <dir> (package resolution base, default cwd)
 *        --entry <file> (islands entry to generate) --handle <script handle>
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scopeOf = (pkg) => (pkg.startsWith('@') ? pkg.split('/')[0] : null);
const fileNameOf = (pkg) => pkg.replace('@', '').replaceAll('/', '-');

// A prop value of the form ["<package>/<Component>", {props}, ...children] is a nested
// element; empty props arrive as [] since PHP's empty array JSON-encodes as a JS array.
const isDescriptor = (value) =>
    Array.isArray(value) &&
    typeof value[0] === 'string' &&
    value[0].includes('/') &&
    value[1] !== null &&
    typeof value[1] === 'object' &&
    (!Array.isArray(value[1]) || value[1].length === 0);

export default async function compile(flags) {
    const root = resolve(flags.root ?? process.cwd());
    const partsDir = resolve(flags.parts ?? join(root, 'parts'));
    const modulesDir = resolve(flags.modules ?? process.cwd());
    const handle = flags.handle ?? 'fragment-islands';

    // All packages — components, react, react-dom — resolve from the consumer, keeping one React instance.
    const consumerRequire = createRequire(join(modulesDir, 'noop.js'));
    const requireImport = async (specifier) => {
        const mod = await import(pathToFileURL(consumerRequire.resolve(specifier)).href);
        return { ...(mod.default ?? {}), ...mod };
    };

    // Component packages need their ESM entry (some publish CJS builds unloadable in Node).
    const importFromConsumer = async (pkg) => {
        let dir = modulesDir;
        let pkgDir = null;
        while (pkgDir === null) {
            const candidate = join(dir, 'node_modules', pkg);
            if (existsSync(join(candidate, 'package.json'))) {
                pkgDir = candidate;
                break;
            }
            const parent = dirname(dir);
            if (parent === dir) {
                throw new Error(`Package "${pkg}" is not installed in ${modulesDir}`);
            }
            dir = parent;
        }
        const manifest = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
        let entry = manifest.exports?.['.'] ?? manifest.module ?? manifest.main ?? 'index.js';
        while (typeof entry === 'object' && entry !== null) {
            entry = entry.import ?? entry.default ?? entry.require ?? Object.values(entry)[0];
        }
        const mod = await import(pathToFileURL(join(pkgDir, entry)).href);
        return { ...(mod.default ?? {}), ...mod };
    };

    const { createElement } = await requireImport('react');
    const { renderToStaticMarkup } = await requireImport('react-dom/server');

    const iconsModules = new Map();
    const iconsFor = async (pkg) => {
        const scope = scopeOf(pkg);
        if (scope === null) {
            return null;
        }
        if (!iconsModules.has(scope)) {
            iconsModules.set(scope, await importFromConsumer(`${scope}/icons`).catch(() => null));
        }
        return iconsModules.get(scope);
    };

    const resolveComponent = async (name) => {
        // A component's identity is its full package name + export, like a JS import.
        const segments = name.split('/');
        const exportName = segments.pop();
        const pkg = segments.join('/');
        if (!pkg || !exportName) {
            throw new Error(`Component "${name}" must be qualified as "<package>/<Component>", e.g. "@scope/package/Component"`);
        }

        let mod;
        try {
            mod = await importFromConsumer(pkg);
        } catch {
            throw new Error(`Package "${pkg}" is not installed in ${modulesDir}`);
        }
        const ComponentExport = mod[exportName];
        if (!ComponentExport) {
            throw new Error(`"${exportName}" is not exported by ${pkg} (exports: ${Object.keys(mod).join(', ') || 'none — CSS-only package'})`);
        }
        return { Component: ComponentExport, pkg };
    };

    // A component is an island when it holds client state — detected per export from its own source (unwrapping memo/forwardRef).
    const STATE_HOOKS = /\buse(State|Reducer|Effect|LayoutEffect|SyncExternalStore)\b/;
    const componentSource = (component) => {
        if (typeof component === 'function') {
            return String(component);
        }
        return componentSource(component?.render ?? component?.type ?? (() => {}));
    };
    const isStateful = (component) => STATE_HOOKS.test(componentSource(component));

    const render = async (name, props) => {
        const { Component, pkg } = await resolveComponent(name);
        const icons = await iconsFor(pkg);
        let usedIcons = false;
        let stateful = isStateful(Component);

        // Descriptors become nested elements; string values naming an icon export become that icon element.
        const transform = async (value) => {
            if (isDescriptor(value)) {
                const [childName, childProps, ...childChildren] = value;
                const child = await resolveComponent(childName);
                stateful ||= isStateful(child.Component);
                return createElement(
                    child.Component,
                    Array.isArray(childProps) ? null : await transform(childProps),
                    ...(await Promise.all(childChildren.map(transform)))
                );
            }
            if (Array.isArray(value)) {
                return Promise.all(value.map(transform));
            }
            if (typeof value === 'string' && value.endsWith('Icon') && icons?.[value]) {
                usedIcons = true;
                return createElement(icons[value]);
            }
            if (value !== null && typeof value === 'object') {
                const transformed = {};
                for (const [key, entry] of Object.entries(value)) {
                    transformed[key] = await transform(entry);
                }
                return transformed;
            }
            return value;
        };

        const { children, ...rest } = await transform(props);
        return { html: renderToStaticMarkup(createElement(Component, rest, ...[].concat(children ?? []))), pkg, usedIcons, stateful };
    };

    /**
     * A package's published css plus that of its transitive same-scope and *-css dependencies, deps first.
     */
    const collectCss = (pkg, fromDir, seen = new Set()) => {
        if (seen.has(pkg)) {
            return '';
        }
        seen.add(pkg);

        let cssPath = null;
        const resolver = createRequire(join(fromDir, 'noop.js'));
        for (const candidate of ['index.css', `${pkg.split('/').pop().replace(/-css$/, '')}.css`]) {
            try {
                cssPath = resolver.resolve(`${pkg}/${candidate}`);
                break;
            } catch {
                // Try the next conventional css entry name.
            }
        }
        if (cssPath === null) {
            // ponytail: a package without a conventionally named css export is skipped along with its subtree.
            return '';
        }

        let pkgDir = dirname(cssPath);
        while (!existsSync(join(pkgDir, 'package.json'))) {
            pkgDir = dirname(pkgDir);
        }
        const scope = scopeOf(pkg);
        const dependencies = Object.keys(JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).dependencies ?? {});

        let css = '';
        for (const dependency of dependencies) {
            // ponytail: "-css" deps may duplicate rules a package also compiled into its own css; harmless, dedupe if size ever matters.
            if ((scope !== null && dependency.startsWith(`${scope}/`)) || dependency.endsWith('-css')) {
                css += collectCss(dependency, pkgDir, seen);
            }
        }
        return css + readFileSync(cssPath, 'utf8') + '\n';
    };

    const extractor = join(fileURLToPath(new URL('.', import.meta.url)), 'extract.php');
    const fragments = JSON.parse(execFileSync('php', [extractor, root], { encoding: 'utf8' }));
    await mkdir(partsDir, { recursive: true });

    // Escaped for a JSON inline-script context, WP-style.
    const jsonScript = (value) => JSON.stringify(value).replaceAll('<', '\\u003c').replaceAll('&', '\\u0026');

    const collectPackages = (value, packages) => {
        if (isDescriptor(value)) {
            packages.add(value[0].split('/').slice(0, -1).join('/'));
            collectPackages(value[1], packages);
            value.slice(2).forEach((child) => collectPackages(child, packages));
        } else if (Array.isArray(value)) {
            value.forEach((entry) => collectPackages(entry, packages));
        } else if (value !== null && typeof value === 'object') {
            Object.values(value).forEach((entry) => collectPackages(entry, packages));
        }
    };

    const islandPackages = new Set();
    const stylesheets = new Map();
    for (const { name: fragment, component, props, file } of fragments) {
        // path → escaper: esc_html (plain), wp_kses_post (html:), or none (raw:).
        const dynamic = new Map();
        const collectMarkers = (value) => {
            if (typeof value === 'string') {
                const marker = value.match(/^%%(html:|raw:)?([\w.]+)%%$/);
                if (marker) {
                    dynamic.set(marker[2], marker[1] ?? '');
                }
            } else if (Array.isArray(value)) {
                value.forEach(collectMarkers);
            } else if (value !== null && typeof value === 'object') {
                Object.values(value).forEach(collectMarkers);
            }
        };
        collectMarkers(props);

        const ESCAPERS = { '': 'esc_html', 'html:': 'wp_kses_post', 'raw:': '' };
        const { html: rendered, pkg, usedIcons, stateful: hydrate } = await render(component, props);
        if (hydrate && dynamic.size > 0) {
            throw new Error(`${file}: interactive fragments do not support closure props yet (${component})`);
        }
        if (hydrate) {
            const involved = new Set([component.split('/').slice(0, -1).join('/')]);
            collectPackages(props, involved);
            involved.forEach((islandPkg) => islandPackages.add(islandPkg));
        }
        let html = rendered.replace(/%%(html:|raw:)?([\w.]+)%%/g, (marker, type, key) => {
            if (!dynamic.has(key)) {
                return marker;
            }
            const escaper = ESCAPERS[dynamic.get(key)];
            return escaper ? `<?php echo ${escaper}((string) $dynamic['${key}']()); ?>` : `<?php echo (string) $dynamic['${key}'](); ?>`;
        });
        if (hydrate) {
            // The islands runtime remounts the component from the inline props script; the static render is the fallback.
            html = `<div data-island="${component}">${html}<script type="application/json">${jsonScript(props)}</script></div>`;
        }

        const iconsPkg = `${scopeOf(pkg)}/icons`;
        const enqueues = [];
        for (const stylePkg of usedIcons && pkg !== iconsPkg ? [pkg, iconsPkg] : [pkg]) {
            const cssName = fileNameOf(stylePkg);
            if (!stylesheets.has(stylePkg)) {
                const css = collectCss(stylePkg, modulesDir);
                stylesheets.set(stylePkg, createHash('md5').update(css).digest('hex').slice(0, 8));
                await writeFile(join(partsDir, `${cssName}.css`), css);
                console.log(`${cssName}.css (${Math.round(css.length / 1024)} kB)`);
            }
            enqueues.push(`wp_enqueue_style('fragment-${cssName}', get_theme_file_uri('parts/${cssName}.css'), [], '${stylesheets.get(stylePkg)}');`);
        }
        if (hydrate) {
            enqueues.push(`wp_enqueue_script('${handle}');`);
        }

        const php = '<?php\n// Generated by wp-fragments compile — do not edit.\n' + enqueues.join('\n') + '\n?>\n' + html + '\n';
        await writeFile(join(partsDir, `${fragment}.php`), php);
        console.log(`${fragment}.php ← ${component}${hydrate ? ' (island)' : ''} (${file})`);
    }

    if (flags.entry) {
        // ponytail: static imports bundle every island package into one script; move to dynamic-import chunks when this grows.
        const registry = [...islandPackages].sort();
        const entry =
            '// Generated by wp-fragments compile from detected interactive fragments — do not edit.\n' +
            "import { mountIslands } from '@achttienvijftien/wp-fragments/islands';\n" +
            registry.map((pkg, index) => `import * as pkg${index} from '${pkg}';\n`).join('') +
            'mountIslands({\n' +
            registry.map((pkg, index) => `\t'${pkg}': pkg${index},\n`).join('') +
            '});\n';
        await writeFile(resolve(flags.entry), entry);
        console.log(`${flags.entry} ← ${registry.length} island packages`);
    }
}

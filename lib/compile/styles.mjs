/**
 * Collects the css of the component packages, from what their scripts inject or else the css files they publish, and writes one stylesheet per package next to the parts.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { entryFileOf, requireFrom } from './consumer.mjs';
import { fileNameOf, scopeOf } from './descriptors.mjs';
import { CSS_HEADER } from './parts-dir.mjs';

const INJECTED_STYLES = fileURLToPath(new URL('./injected-styles.mjs', import.meta.url));

/**
 * The css a package's scripts add to the document when they load, dependencies first, or '' when they add none.
 */
const injectedCss = (pkg, fromDir) => {
    try {
        const entry = entryFileOf(pkg, fromDir);
        const output = execFileSync(process.execPath, [INJECTED_STYLES, entry], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
        // Only the last line is read, as a module may print something of its own while loading.
        return JSON.parse(output.trimEnd().split('\n').pop()).map((css) => `${css}\n`).join('');
    } catch (error) {
        const reason = String(error.stderr || error.message).trim().split('\n').pop();
        console.warn(`erling: ${pkg} could not be loaded to read the styles its scripts add (${reason}); using its css files instead.`);
        return '';
    }
};

/**
 * The css file a package publishes under one of the conventional names, or null.
 */
const cssFileOf = (pkg, fromDir) => {
    const resolver = requireFrom(fromDir);
    for (const candidate of ['index.css', `${pkg.split('/').pop().replace(/-css$/, '')}.css`]) {
        try {
            return resolver.resolve(`${pkg}/${candidate}`);
        } catch {
            // Try the next conventional css entry name.
        }
    }
    return null;
};

/**
 * The names of a package's dependencies, read from the package.json above one of its files.
 */
const dependenciesOf = (file) => {
    let pkgDir = dirname(file);
    while (!existsSync(join(pkgDir, 'package.json'))) {
        pkgDir = dirname(pkgDir);
    }
    return { pkgDir, names: Object.keys(JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).dependencies ?? {}) };
};

/**
 * A package's published css plus that of its transitive same-scope and *-css dependencies, deps first.
 */
const collectCss = (pkg, fromDir, warn, seen = new Set()) => {
    if (seen.has(pkg)) {
        return '';
    }
    seen.add(pkg);

    const cssFile = cssFileOf(pkg, fromDir);
    if (cssFile === null) {
        // ponytail: a package without a conventionally named css export is skipped along with its subtree.
        warn(pkg);
        return '';
    }

    const scope = scopeOf(pkg);
    const { pkgDir, names } = dependenciesOf(cssFile);

    let css = '';
    for (const dependency of names) {
        // ponytail: "-css" deps may duplicate rules a package also compiled into its own css; harmless, dedupe if size ever matters.
        if ((scope !== null && dependency.startsWith(`${scope}/`)) || dependency.endsWith('-css')) {
            css += collectCss(dependency, pkgDir, warn, seen);
        }
    }
    return css + readFileSync(cssFile, 'utf8') + '\n';
};

/**
 * The stylesheet writer for one compile run; `written` lists the files it wrote.
 */
export function createStylesheets({ modulesDir, partsDir }) {
    const written = new Set();
    const enqueueLines = new Map();
    const warned = new Set();

    const warnOnce = (pkg) => {
        if (!warned.has(pkg)) {
            warned.add(pkg);
            console.warn(`No css found for ${pkg} (tried index.css and its short name); skipping it and its dependencies.`);
        }
    };

    /**
     * Write a package's stylesheet and return its wp_enqueue_style line, or null when the package publishes no css.
     */
    const writeStylesheet = async (pkg) => {
        // ponytail: a package that injects nothing itself but depends on one that does loses its own css files, add those per package when one turns up.
        const injected = injectedCss(pkg, modulesDir);
        const css = injected || collectCss(pkg, modulesDir, warnOnce);
        if (css === '') {
            return null;
        }

        // The content hash is the version WordPress appends to the url, so browsers refetch only when the css changes.
        const cssName = fileNameOf(pkg);
        const version = createHash('md5').update(css).digest('hex').slice(0, 8);
        await writeFile(join(partsDir, `${cssName}.css`), `${CSS_HEADER}\n${css}`);
        written.add(`${cssName}.css`);
        console.log(`${cssName}.css (${Math.round(css.length / 1024)} kB, ${injected ? 'injected by its scripts' : 'from its css files'})`);

        return `wp_enqueue_style('erling-${cssName}', get_theme_file_uri('parts/${cssName}.css'), [], '${version}');`;
    };

    return {
        written,

        /**
         * Write the stylesheets that parts compiled from this package need, once per run, and return the lines of PHP with which the part asks for the ones Component::render() does not enqueue.
         */
        async writeAndEnqueue(pkg, usedIcons) {
            const iconsPkg = `${scopeOf(pkg)}/icons`;
            const lines = [];
            for (const stylePkg of usedIcons && pkg !== iconsPkg ? [pkg, iconsPkg] : [pkg]) {
                if (!enqueueLines.has(stylePkg)) {
                    enqueueLines.set(stylePkg, await writeStylesheet(stylePkg));
                }
                // Component::render() enqueues the stylesheet of the part's own package, so only the icons one needs a line.
                if (stylePkg !== pkg && enqueueLines.get(stylePkg) !== null) {
                    lines.push(enqueueLines.get(stylePkg));
                }
            }
            return lines;
        },
    };
}

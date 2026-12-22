/**
 * Collects the css of the component packages, from what their scripts inject or else the css files they publish, and writes one stylesheet per package next to the parts.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { entryFileOf, findPackageDir, requireFrom } from './consumer.mjs';
import { fileNameOf, scopeOf } from './descriptors.mjs';
import { CSS_HEADER } from './parts-dir.mjs';

const INJECTED_STYLES = fileURLToPath(new URL('./injected-styles.mjs', import.meta.url));

/**
 * The css a package's scripts add to the document when they load, dependencies first, or '' when they add none.
 */
const injectedCss = (pkg, fromDir) => {
    try {
        const entry = entryFileOf(pkg, fromDir);
        // A package that ships css only has no script to load.
        if (!existsSync(entry)) {
            return '';
        }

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
 * The real directory of an installed package, or null when it is not installed.
 */
const installedDirOf = (pkg, fromDir) => {
    try {
        // Where node_modules holds links, a package's own dependencies sit next to its real directory.
        return realpathSync(findPackageDir(pkg, fromDir));
    } catch {
        return null;
    }
};

/**
 * The css file a package names in its package.json, or publishes under one of the conventional names, or null.
 */
const cssFileOf = (pkg, fromDir) => {
    const dir = installedDirOf(pkg, fromDir);
    if (dir !== null) {
        const { style, main } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
        const named = [style, main].find((file) => file?.endsWith('.css') && existsSync(join(dir, file)));
        if (named) {
            return join(dir, named);
        }
    }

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
 * The names of a package's dependencies, read from the package.json in or above one of its directories.
 */
const dependenciesOf = (dir) => {
    let pkgDir = dir;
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
    // A package without css of its own, such as a React package published next to its "-css" package, can still name css in its dependencies.
    const dirInPackage = cssFile === null ? installedDirOf(pkg, fromDir) : dirname(cssFile);
    if (dirInPackage === null) {
        warn(pkg);
        return '';
    }

    const scope = scopeOf(pkg);
    const { pkgDir, names } = dependenciesOf(dirInPackage);

    let css = '';
    for (const dependency of names) {
        // ponytail: "-css" deps may duplicate rules a package also compiled into its own css; harmless, dedupe if size ever matters.
        if ((scope !== null && dependency.startsWith(`${scope}/`)) || dependency.endsWith('-css')) {
            css += collectCss(dependency, pkgDir, warn, seen);
        }
    }
    if (cssFile === null) {
        if (css === '') {
            warn(pkg);
        }
        return css;
    }
    return css + readFileSync(cssFile, 'utf8') + '\n';
};

/**
 * The stylesheet writer for one compile run; `written` lists the files it wrote.
 */
export function createStylesheets({ modulesDir, partsDir }) {
    const written = new Set();
    const hasCss = new Map();
    const warned = new Set();

    const warnOnce = (pkg) => {
        if (!warned.has(pkg)) {
            warned.add(pkg);
            console.warn(`No css found for ${pkg} (tried its package.json, index.css, its short name and its dependencies); skipping it.`);
        }
    };

    /**
     * Write a package's stylesheet and tell whether the package has any css.
     */
    const writeStylesheet = async (pkg) => {
        // ponytail: a package that injects nothing itself but depends on one that does loses its own css files, add those per package when one turns up.
        const injected = injectedCss(pkg, modulesDir);
        const css = injected || collectCss(pkg, modulesDir, warnOnce);
        if (css === '') {
            return false;
        }

        const cssName = fileNameOf(pkg);
        await writeFile(join(partsDir, `${cssName}.css`), `${CSS_HEADER}\n${css}`);
        written.add(`${cssName}.css`);
        console.log(`${cssName}.css (${Math.round(css.length / 1024)} kB, ${injected ? 'injected by its scripts' : 'from its css files'})`);

        return true;
    };

    return {
        written,

        /**
         * Write the stylesheets of the packages in a part, its own first, once per run, and return the lines of PHP with which the part asks for the others.
         */
        async writeAndEnqueue([ownPkg, ...otherPkgs]) {
            for (const pkg of [ownPkg, ...otherPkgs]) {
                if (!hasCss.has(pkg)) {
                    hasCss.set(pkg, await writeStylesheet(pkg));
                }
            }
            // Component::render() enqueues the stylesheet of the part's own package.
            return otherPkgs.filter((pkg) => hasCss.get(pkg)).map((pkg) => `\\AchttienVijftien\\Erling\\Component::style('${pkg}', $location);`);
        },
    };
}

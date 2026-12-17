/**
 * Loads modules from the consumer project, so components, icons and React all come from the one place the consumer installed them.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BuildError } from './build-error.mjs';
import { packageOf, scopeOf } from './descriptors.mjs';

/**
 * A require() that resolves from a directory; createRequire wants a file path there, but the file need not exist.
 */
export const requireFrom = (dir) => createRequire(join(dir, 'noop.js'));

/**
 * A module file's exports as one flat object, whether it was published as ESM or CommonJS.
 */
const importFile = async (file) => {
    const mod = await import(pathToFileURL(file).href);
    return { ...(mod.default ?? {}), ...mod };
};

/**
 * The directory of an installed package, searched in node_modules from the base directory upwards.
 */
export const findPackageDir = (pkg, baseDir) => {
    for (let dir = baseDir; ; dir = dirname(dir)) {
        const candidate = join(dir, 'node_modules', pkg);
        if (existsSync(join(candidate, 'package.json'))) {
            return candidate;
        }
        if (dirname(dir) === dir) {
            throw new BuildError(`Package "${pkg}" is not installed in ${baseDir}`);
        }
    }
};

/**
 * A package's ESM entry file, preferred because some packages publish CommonJS builds that Node cannot load.
 */
const esmEntryOf = (pkgDir) => {
    const manifest = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
    let entry = manifest.exports?.['.'] ?? manifest.module ?? manifest.main ?? 'index.js';
    while (typeof entry === 'object' && entry !== null) {
        entry = entry.import ?? entry.default ?? entry.require ?? Object.values(entry)[0];
    }
    return join(pkgDir, entry);
};

/**
 * The file an installed package is loaded from.
 */
export const entryFileOf = (pkg, baseDir) => esmEntryOf(findPackageDir(pkg, baseDir));

/**
 * The loaders for one consumer, resolving everything from its modules directory.
 */
export function createConsumer(modulesDir) {
    const consumerRequire = requireFrom(modulesDir);
    const iconModules = new Map();

    const importPackage = async (pkg) => importFile(entryFileOf(pkg, modulesDir));

    return {
        // CommonJS require from the consumer, giving a module's one shared exports object.
        require: consumerRequire,

        // Import a module by the specifier the consumer would use, such as 'react-dom/server'.
        importModule: async (specifier) => importFile(consumerRequire.resolve(specifier)),

        /**
         * The component a "<package>/<Export>" name refers to, with the package it came from.
         */
        async resolveComponent(name) {
            const pkg = packageOf(name);
            const exportName = name.split('/').pop();
            if (!pkg || !exportName) {
                throw new BuildError(`Component "${name}" must be qualified as "<package>/<Component>", e.g. "@scope/package/Component"`);
            }

            let mod;
            try {
                mod = await importPackage(pkg);
            } catch (error) {
                throw error instanceof BuildError ? error : new BuildError(`Package "${pkg}" could not be loaded: ${error.message}`);
            }
            if (!mod[exportName]) {
                throw new BuildError(`"${exportName}" is not exported by ${pkg} (exports: ${Object.keys(mod).join(', ') || 'none — CSS-only package'})`);
            }
            return { Component: mod[exportName], pkg };
        },

        /**
         * The icons module of a package's scope ("@scope/icons"), or null when there is none.
         */
        async iconsFor(pkg) {
            const scope = scopeOf(pkg);
            if (scope === null) {
                return null;
            }
            if (!iconModules.has(scope)) {
                iconModules.set(scope, await importPackage(`${scope}/icons`).catch(() => null));
            }
            return iconModules.get(scope);
        },
    };
}

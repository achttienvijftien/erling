/**
 * Runs the PHP extractor, which prints every Component::render and Component::style call site under a root as JSON.
 */
import { execFileSync } from 'node:child_process';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { BuildError } from './compile/build-error.mjs';

/**
 * The extractor's JSON for a root, with the CLI's --exclude and --engine flags.
 */
export function callSitesJson(root, { exclude = [], engine = [] } = {}) {
    const extractor = fileURLToPath(new URL('./extract.php', import.meta.url));
    const flags = [...exclude.map((dir) => `--exclude=${underRoot(root, dir)}`), ...engine.map((className) => `--engine=${className}`)];

    // The JSON grows with every enum and when group, past the 1 MiB that Node buffers by default.
    return execFileSync('php', [extractor, ...flags, root], { encoding: 'utf8', maxBuffer: Infinity });
}

/**
 * An excluded directory as the root-relative path the extractor compares with, however it was written: relative to the root, with ./ or absolute.
 */
function underRoot(root, dir) {
    const path = relative(root, resolve(root, dir));
    if (path === '' || isAbsolute(path) || /^\.\.([\\/]|$)/.test(path)) {
        throw new BuildError(`--exclude ${dir} is not a directory under the root ${root}`);
    }
    return path;
}

#!/usr/bin/env node
/**
 * wp-fragments CLI: compile | icons | extract.
 */
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

// Component bundles may import their stylesheet, which Node cannot load; the css is collected separately.
register('data:text/javascript,' + encodeURIComponent('export async function load(url, context, next) { return url.endsWith(".css") ? { format: "module", shortCircuit: true, source: "" } : next(url, context); }'));

const USAGE = 'Usage: wp-fragments <compile|icons|extract> [--root <dir>] [--exclude <dir>]... [--parts <dir>] [--modules <dir>] [--entry <file>] [--handle <name>] [--source <module.js>] [--out <file.php>]';
const [command, ...rest] = process.argv.slice(2);

let flags;
try {
    // Strict parsing rejects unknown flags, missing values and stray arguments.
    ({ values: flags } = parseArgs({
        args: rest,
        strict: true,
        options: {
            ...Object.fromEntries(['root', 'parts', 'modules', 'entry', 'handle', 'source', 'out'].map((name) => [name, { type: 'string' }])),
            exclude: { type: 'string', multiple: true },
        },
    }));
} catch (error) {
    console.error(`${error.message}\n${USAGE}`);
    process.exit(1);
}

const libDir = fileURLToPath(new URL('../lib/', import.meta.url));

try {
    switch (command) {
        case 'compile':
            await (await import(join(libDir, 'compile.mjs'))).default(flags);
            break;
        case 'icons':
            await (await import(join(libDir, 'icons.mjs'))).default(flags);
            break;
        case 'extract':
            process.stdout.write((await import(join(libDir, 'extract.mjs'))).callSitesJson(resolve(flags.root ?? process.cwd()), flags.exclude));
            break;
        default:
            console.error(USAGE);
            process.exit(1);
    }
} catch (error) {
    // A failed child process already printed its message, a BuildError is one readable line, and anything else is a bug that gets its full stack.
    if (typeof error.status !== 'number') {
        console.error(error.name === 'BuildError' ? `wp-fragments: ${error.message}` : error);
    }
    process.exit(1);
}

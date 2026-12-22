#!/usr/bin/env node
/**
 * erling CLI: compile | icons | extract.
 */
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

// Component bundles may import their stylesheet, which Node cannot load; the css is collected separately.
import '../lib/compile/css-imports.mjs';

const USAGE = 'Usage: erling <compile|icons|extract> [--root <dir>] [--exclude <dir>]... [--engine <class>]... [--parts <dir>] [--modules <dir>] [--entry <file>] [--handle <name>] [--source <module.js>] [--out <file.php>]';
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
            engine: { type: 'string', multiple: true },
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
            process.stdout.write((await import(join(libDir, 'extract.mjs'))).callSitesJson(resolve(flags.root ?? process.cwd()), flags));
            break;
        default:
            console.error(USAGE);
            process.exit(1);
    }
} catch (error) {
    // A failed child process already printed its message, a BuildError is one readable line, and anything else is a bug that gets its full stack.
    if (typeof error.status !== 'number') {
        console.error(error.name === 'BuildError' ? `erling: ${error.message}` : error);
    }
    process.exit(1);
}

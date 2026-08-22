#!/usr/bin/env node
/**
 * wp-fragments CLI: compile | icons | extract.
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

const [command, ...rest] = process.argv.slice(2);

const flags = {};
for (let i = 0; i < rest.length; i += 2) {
    if (!rest[i].startsWith('--')) {
        console.error(`Unexpected argument "${rest[i]}"`);
        process.exit(1);
    }
    flags[rest[i].slice(2)] = rest[i + 1];
}

const libDir = fileURLToPath(new URL('../lib/', import.meta.url));

switch (command) {
    case 'compile':
        await (await import(join(libDir, 'compile.mjs'))).default(flags);
        break;
    case 'icons':
        await (await import(join(libDir, 'icons.mjs'))).default(flags);
        break;
    case 'extract':
        process.stdout.write(execFileSync('php', [join(libDir, 'extract.php'), resolve(flags.root ?? process.cwd())], { encoding: 'utf8' }));
        break;
    default:
        console.error('Usage: wp-fragments <compile|icons|extract> [--root <dir>] [--parts <dir>] [--modules <dir>] [--entry <file>] [--handle <name>] [--source <module.js>] [--out <file.php>]');
        process.exit(1);
}

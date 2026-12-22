/**
 * What the tests of the extractor share: running it on a fixture case or on files written for one test.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';

export const pkgDir = fileURLToPath(new URL('..', import.meta.url));
export const cli = join(pkgDir, 'bin/cli.mjs');

// A scan root outside the package holding the given files, as relative path → content; removed after the tests.
const temporaryRoots = [];
after(() => temporaryRoots.forEach((root) => rmSync(root, { recursive: true, force: true })));
export const temporaryRoot = (files) => {
    const root = mkdtempSync(join(tmpdir(), 'erling-'));
    temporaryRoots.push(root);
    for (const [path, content] of Object.entries(files)) {
        mkdirSync(join(root, path, '..'), { recursive: true });
        writeFileSync(join(root, path), content);
    }
    return root;
};
export const template = (call) => `<?php\nuse AchttienVijftien\\Erling\\Component;\n\n${call}\n`;

// The Composer autoloader that provides the parser, found from the package upwards as the extractor does.
export const parserAutoloader = () => {
    for (let dir = pkgDir; dir !== dirname(dir); dir = dirname(dir)) {
        if (existsSync(join(dir, 'vendor/autoload.php'))) {
            return join(dir, 'vendor/autoload.php');
        }
    }
    throw new Error('No vendor/autoload.php was found above the package.');
};

export const extract = (name) => {
    const run = spawnSync('php', [join(pkgDir, 'lib/extract.php'), join(pkgDir, 'test/fixture/cases', name)], { encoding: 'utf8' });
    return { ...run, parts: run.status === 0 ? JSON.parse(run.stdout) : null };
};

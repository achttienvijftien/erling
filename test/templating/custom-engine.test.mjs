import { spawnSync } from 'node:child_process';
import { describe, it } from 'node:test';
import assert from 'node:assert';

import { cli, parserAutoloader, temporaryRoot } from '../extractor.mjs';

describe('an engine of the consumer', () => {
    it('reads another template language through an engine of the consumer', () => {
        const root = temporaryRoot({
            // The consumer's autoloader provides the parser and the engine.
            'vendor/autoload.php': `<?php
require '${parserAutoloader()}';
spl_autoload_register(static function (string $class): void {
    if ($class === 'App\\Bracket') {
        require __DIR__ . '/../Bracket.php';
    }
});
`,
            'Bracket.php': `<?php
namespace App;

final class Bracket implements \\AchttienVijftien\\Erling\\Extract\\Templating\\Engine {
    public function supports(string $file): bool {
        return str_ends_with($file, '.bracket');
    }

    public function toPhp(string $template): string {
        return str_replace(['[[', ']]'], ['<?php ', '; ?>'], $template);
    }
}
`,
            'template.bracket': "<p>\n\t[[\\AchttienVijftien\\Erling\\Component::render('@fixture/ui/Label')]]\n</p>\n",
        });
        const run = (...flags) => spawnSync('node', [cli, 'extract', '--root', root, ...flags], { encoding: 'utf8' });

        const read = run('--engine', 'App\\Bracket');
        assert.strictEqual(read.status, 0, read.stderr);
        assert.deepStrictEqual(JSON.parse(read.stdout).map((f) => [f.file, f.line]), [['template.bracket', 2]]);

        assert.deepStrictEqual(JSON.parse(run().stdout), [], 'no built-in engine supports the file');

        const unknown = run('--engine', 'App\\Missing');
        assert.strictEqual(unknown.status, 1);
        assert.match(unknown.stderr, /^--engine App\\Missing is not a class that implements /);
    });
});

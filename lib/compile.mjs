/**
 * Compile every Component::render call site in a consumer's PHP into self-contained
 * parts/<name>.php fragments, with per-package CSS and interactive islands detected
 * from the component packages themselves.
 *
 * Flags: --root <dir> (scan root, default cwd) --parts <dir> (default <root>/parts)
 *        --exclude <dir> (directory under the root to leave unscanned, repeatable)
 *        --modules <dir> (package resolution base, default cwd)
 *        --entry <file> (islands entry to generate) --handle <script handle>
 */
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

// The steps live in ./compile/: consumer loads packages, render turns React into markup, holes and independence
// handle the runtime values, fragment compiles one call site, and styles, partials and islands-entry write the files.
import { createConsumer } from './compile/consumer.mjs';
import { collectPackages, packageOf } from './compile/descriptors.mjs';
import { compileFragment } from './compile/fragment.mjs';
import { writeIslandsEntry } from './compile/islands-entry.mjs';
import { removeStale, writePartial } from './compile/partials.mjs';
import { createRenderer } from './compile/render.mjs';
import { createStylesheets } from './compile/styles.mjs';
import { callSitesJson } from './extract.mjs';

export default async function compile(flags) {
    const root = resolve(flags.root ?? process.cwd());
    const partsDir = resolve(flags.parts ?? join(root, 'parts'));
    const modulesDir = resolve(flags.modules ?? process.cwd());
    const handle = flags.handle ?? 'fragment-islands';

    const render = await createRenderer(createConsumer(modulesDir));
    const stylesheets = createStylesheets({ modulesDir, partsDir });
    const partials = new Set();
    const islandPackages = new Set();

    const callSites = JSON.parse(callSitesJson(root, flags.exclude));
    await mkdir(partsDir, { recursive: true });

    for (const callSite of callSites) {
        const { name, component, props, file } = callSite;
        const { html, pkg, usedIcons, isIsland } = await compileFragment(callSite, render);

        const enqueues = await stylesheets.writeAndEnqueue(pkg, usedIcons);
        if (isIsland) {
            enqueues.push(`wp_enqueue_script('${handle}');`);
            islandPackages.add(packageOf(component));
            collectPackages(props, islandPackages);
        }

        partials.add(await writePartial(partsDir, name, enqueues, html));
        console.log(`${name}.php ← ${component}${isIsland ? ' (island)' : ''} (${file})`);
    }

    if (callSites.length > 0) {
        const removed = await removeStale(partsDir, new Set([...partials, ...stylesheets.written]));
        removed.forEach((name) => console.log(`${name} removed: no call site compiles to it any more`));
    } else {
        // Finding no call sites usually means a wrong --root, so what an earlier run compiled is left in place.
        console.warn(`wp-fragments: no Component::render call sites found under ${root}; the compiled files in ${partsDir} were left as they are`);
    }

    if (flags.entry) {
        await writeIslandsEntry(flags.entry, islandPackages);
    }
}

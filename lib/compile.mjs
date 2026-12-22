/**
 * Compile every Component::render call site in a consumer's PHP into self-contained
 * parts (parts/<name>.php), with per-package CSS and interactive islands detected
 * from the component packages themselves; a Component::style call site gets its package's CSS only.
 *
 * Flags: --root <dir> (scan root, default cwd) --parts <dir> (default <root>/parts)
 *        --exclude <dir> (directory under the root to leave unscanned, repeatable)
 *        --engine <class> (PHP class that reads another template language, repeatable)
 *        --modules <dir> (package resolution base, default cwd)
 *        --entry <file> (islands entry to generate) --handle <script handle>
 */
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

// The steps live in ./compile/: consumer loads packages, render turns React into markup, holes, ids and independence
// handle the runtime values, part compiles one call site, and styles, parts-dir and islands-entry write the files.
import { BuildError } from './compile/build-error.mjs';
import { createConsumer } from './compile/consumer.mjs';
import { collectPackages, fileNameOf, scopeOf } from './compile/descriptors.mjs';
import { compilePart } from './compile/part.mjs';
import { writeIslandsEntry } from './compile/islands-entry.mjs';
import { removeStale, writePart } from './compile/parts-dir.mjs';
import { createRenderer } from './compile/render.mjs';
import { createStylesheets } from './compile/styles.mjs';
import { callSitesJson } from './extract.mjs';

export default async function compile(flags) {
    const root = resolve(flags.root ?? process.cwd());
    const partsDir = resolve(flags.parts ?? join(root, 'parts'));
    const modulesDir = resolve(flags.modules ?? process.cwd());
    const handle = flags.handle ?? 'erling-islands';

    const render = await createRenderer(createConsumer(modulesDir));
    const stylesheets = createStylesheets({ modulesDir, partsDir });
    const parts = new Set();
    const islandPackages = new Set();

    const callSites = JSON.parse(callSitesJson(root, flags));
    await mkdir(partsDir, { recursive: true });

    for (const callSite of callSites) {
        if (callSite.style) {
            // A Component::style call site asks for the stylesheet of a package and has no part.
            await stylesheets.writeAndEnqueue([callSite.style]);
            if (!stylesheets.written.has(`${fileNameOf(callSite.style)}.css`)) {
                throw new BuildError(`${callSite.file}:${callSite.line}: ${callSite.style} has no css to write a stylesheet from`);
            }
            continue;
        }

        const { name, component, props, file } = callSite;
        const { html, idLines, pkg, usedIcons, isIsland } = await compilePart(callSite, render);

        // The part's own package comes first, then those of the elements and icons inside it.
        const packages = new Set([pkg]);
        collectPackages(props, packages);
        if (usedIcons) {
            packages.add(`${scopeOf(pkg)}/icons`);
        }

        const enqueues = await stylesheets.writeAndEnqueue([...packages]);
        if (isIsland) {
            enqueues.push(`wp_enqueue_script('${handle}');`);
            packages.forEach((used) => islandPackages.add(used));
        }

        parts.add(await writePart(partsDir, name, [...idLines, ...enqueues], html));
        console.log(`${name}.php ← ${component}${isIsland ? ' (island)' : ''} (${file})`);
    }

    if (callSites.length > 0) {
        const removed = await removeStale(partsDir, new Set([...parts, ...stylesheets.written]));
        removed.forEach((name) => console.log(`${name} removed: no call site compiles to it any more`));
    } else {
        // Finding no call sites usually means a wrong --root, so what an earlier run compiled is left in place.
        console.warn(`erling: no Component::render call sites found under ${root}; the compiled files in ${partsDir} were left as they are`);
    }

    if (flags.entry) {
        await writeIslandsEntry(flags.entry, islandPackages);
    }
}

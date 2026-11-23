/**
 * Compiles one call site into the markup of its partial, refusing whatever cannot be compiled once and filled in at runtime.
 */
import { BuildError } from './build-error.mjs';
import { fillHoles, holesIn } from './holes.mjs';
import { assertIndependent } from './independence.mjs';

// Escaped for a JSON inline-script context, WP-style.
const jsonScript = (value) => JSON.stringify(value).replaceAll('<', '\\u003c').replaceAll('&', '\\u0026');

/**
 * Wrap an island's static markup with the props the islands runtime remounts it from; the static render is the fallback.
 */
const asIsland = (component, html, props) => `<div data-island="${component}">${html}<script type="application/json">${jsonScript(props)}</script></div>`;

/**
 * The markup for one call site, with its holes filled with PHP, plus what the partial needs enqueued.
 */
export async function compileFragment(callSite, render) {
    const { component, props, file, line } = callSite;
    const where = `${file}:${line}: ${component}`;
    const holes = holesIn(props);
    const { html: rendered, pkg, usedIcons, isIsland } = await render(component, props).catch((error) => {
        // A build error from the renderer knows the component but not the call site that asked for it.
        throw new BuildError(error instanceof BuildError ? `${where}: ${error.message}` : `${where} could not be rendered: ${error.message.split('\n')[0]}`);
    });

    if (isIsland && holes.size > 0) {
        throw new BuildError(`${where} is interactive (it holds client state or handles an event), and interactive fragments do not support closure props yet`);
    }
    if (rendered.includes('<?')) {
        throw new BuildError(`${where} rendered markup containing "<?", which PHP would parse as code in the generated partial`);
    }
    if (isIsland && usedIcons) {
        throw new BuildError(`${where} is interactive and uses an icon, which the browser runtime cannot revive yet`);
    }

    const html = fillHoles(rendered, holes, where);
    if (isIsland) {
        return { html: asIsland(component, html, props), pkg, usedIcons, isIsland };
    }

    await assertIndependent({ render, callSite, rendered, holes, where });
    return { html, pkg, usedIcons, isIsland };
}

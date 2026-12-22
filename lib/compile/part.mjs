/**
 * Compiles one call site into the markup of its part, refusing whatever cannot be compiled once and filled in at runtime.
 */
import { BuildError } from './build-error.mjs';
import { fillHoles, holesIn } from './holes.mjs';
import { fillIds, idMarker } from './ids.mjs';
import { assertIndependent } from './independence.mjs';

// Escaped for a JSON inline-script context, WP-style.
const jsonScript = (value) => JSON.stringify(value).replaceAll('<', '\\u003c').replaceAll('&', '\\u0026');

/**
 * Wrap an island's markup with what the islands runtime needs to take it over: the props and the prefix of its ids.
 */
const asIsland = (component, html, props) => `<div data-island="${component}" data-island-ids="${idMarker(0)}">${html}<script type="application/json">${jsonScript(props)}</script></div>`;

/**
 * The markup for one call site, with its holes and ids filled with PHP, plus what the part needs set up and enqueued.
 */
export async function compilePart(callSite, render) {
    const { component, props, file, line } = callSite;
    const where = `${file}:${line}: ${component}`;
    const holes = holesIn(props);
    const { html: rendered, pkg, usedIcons, isIsland } = await render(component, props).catch((error) => {
        // A build error from the renderer knows the component but not the call site that asked for it.
        throw new BuildError(error instanceof BuildError ? `${where}: ${error.message}` : `${where} could not be rendered: ${error.message.split('\n')[0]}`);
    });

    if (isIsland && holes.size > 0) {
        throw new BuildError(`${where} is interactive (it holds client state or handles an event), and interactive parts do not support closure props yet`);
    }
    if (rendered.includes('<?')) {
        throw new BuildError(`${where} rendered markup containing "<?", which PHP would parse as code in the generated part`);
    }
    if (isIsland && usedIcons) {
        throw new BuildError(`${where} is interactive and uses an icon, which the browser runtime cannot revive yet`);
    }

    const filled = fillHoles(rendered, holes, where);
    const { html, idLines } = fillIds(isIsland ? asIsland(component, filled, props) : filled, where);
    if (!isIsland) {
        await assertIndependent({ render, callSite, rendered, holes, where });
    }
    return { html, idLines, pkg, usedIcons, isIsland };
}

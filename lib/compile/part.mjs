/**
 * Compiles one call site into the markup of its part, refusing whatever cannot be compiled once and filled in at runtime.
 */
import { BuildError } from './build-error.mjs';
import { fillHoles, holesIn, markerOf, phpForJson } from './holes.mjs';
import { fillIds, idMarker } from './ids.mjs';
import { assertIndependent } from './independence.mjs';

// Escaped for a JSON inline-script context, WP-style.
const jsonScript = (value) => JSON.stringify(value).replaceAll('<', '\\u003c').replaceAll('&', '\\u0026');

/**
 * The props of an island as JSON, with PHP for its runtime values and a reference for content the server renders.
 */
const islandProps = (props, holes, rendered) =>
    [...holes].reduce(
        (json, [path, type]) => json.replaceAll(JSON.stringify(markerOf(path, type)), () => (type === '' ? phpForJson(path, rendered) : JSON.stringify({ erlingSlot: path }))),
        jsonScript(props)
    );

/**
 * Content from the server that an island does not show at first, which waits in templates until it does.
 */
const waitingSlots = (holes, rendered) =>
    [...holes]
        .filter(([path, type]) => type !== '' && !rendered.includes(markerOf(path, type)))
        .map(([path, type]) => `<template data-slot="${path}">${markerOf(path, type)}</template>`)
        .join('');

/**
 * An island's markup with what the islands runtime needs to take it over: the prefix of its ids, its hidden content and its props.
 */
const asIsland = (component, rendered, holes, props, where) =>
    `<div data-island="${component}" data-island-ids="${idMarker(0)}">${fillHoles(rendered + waitingSlots(holes, rendered), holes, where, true)}<script type="application/json">${islandProps(props, holes, rendered)}</script></div>`;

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

    if (rendered.includes('<?')) {
        throw new BuildError(`${where} rendered markup containing "<?", which PHP would parse as code in the generated part`);
    }
    if (isIsland && usedIcons) {
        throw new BuildError(`${where} is interactive and uses an icon, which the browser runtime cannot revive yet`);
    }

    const { html, idLines } = fillIds(isIsland ? asIsland(component, rendered, holes, props, where) : fillHoles(rendered, holes, where), where);

    // Content from the server reaches an island as one element, whatever is in it.
    const sampled = isIsland ? new Map([...holes].filter(([, type]) => type === '')) : holes;
    await assertIndependent({ render, callSite, rendered, holes: sampled, where });
    return { html, idLines, pkg, usedIcons, isIsland };
}

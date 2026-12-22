/**
 * What the build (lib/compile) and the browser runtime (mount.js) agree on about props: nested elements, and content the server renders.
 */

// A prop value of the form ["<package>/<Component>", {props}, ...children] is a nested
// element; empty props arrive as [] since PHP's empty array JSON-encodes as a JS array.
export const isDescriptor = (value) =>
    Array.isArray(value) &&
    typeof value[0] === 'string' &&
    value[0].includes('/') &&
    value[1] !== null &&
    typeof value[1] === 'object' &&
    (!Array.isArray(value[1]) || value[1].length === 0);

/**
 * The element that holds content the server rendered inside an island, which React leaves alone.
 */
export const slotElement = (createElement, path, html, ref) =>
    createElement('erling-slot', { ref, 'data-slot': path, style: { display: 'contents' }, suppressHydrationWarning: true, dangerouslySetInnerHTML: { __html: html } });

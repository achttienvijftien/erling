/**
 * The shape of a nested element in props, shared by the build (lib/compile) and the browser runtime (mount.js).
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

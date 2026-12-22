/**
 * Holes: the runtime values in a part, which the extractor writes as whole-string markers %%<type><prop path>%% and this module turns into PHP.
 */
import { BuildError } from './build-error.mjs';

export const MARKERS = /%%(html:|raw:|slot:)?([\w.-]+)%%/g;
export const WHOLE_MARKER = new RegExp(`^${MARKERS.source}$`);

// The PHP each type of hole compiles to; at runtime $dynamic maps a prop path to its closure.
const PHP_FOR_HOLE = {
    '': (path) => `<?php echo esc_html((string) $dynamic['${path}']()); ?>`,
    'html:': (path) => `<?php echo wp_kses_post((string) $dynamic['${path}']()); ?>`,
    'raw:': (path) => `<?php echo (string) $dynamic['${path}'](); ?>`,
    'slot:': (path) => `<?php $dynamic['${path}'](); ?>`,
};

const phpForUrl = (path) => `<?php echo esc_url((string) $dynamic['${path}']()); ?>`;

// Markup that ends where the value of an attribute with an address starts.
const AT_URL_START = /\s(?:action|cite|data|formaction|href|poster|src|xlink:href)="$/;

// The props React prints as an attribute with an address.
const URL_PROP = /(?:^|\.)(?:action|cite|formAction|href|poster|src|xlinkHref)$/;

/**
 * The PHP that prints a text hole as JSON for the browser: the text or address as the markup has it, or going by the name of the prop where the markup doesn't print it.
 */
export const phpForJson = (path, rendered) => {
    const before = rendered.split(markerOf(path, '')).slice(0, -1);
    const isUrl = before.length === 0 ? URL_PROP.test(path) : before.some((markup) => AT_URL_START.test(markup));
    return `<?php echo \\AchttienVijftien\\Erling\\Component::json(${isUrl ? 'esc_url' : 'esc_html'}((string) $dynamic['${path}']())); ?>`;
};

// The marker the extractor wrote for a hole.
export const markerOf = (path, type) => `%%${type}${path}%%`;

/**
 * Every hole in a props tree, as prop path → marker type.
 */
export const holesIn = (value, holes = new Map()) => {
    if (typeof value === 'string') {
        const marker = value.match(WHOLE_MARKER);
        if (marker) {
            holes.set(marker[2], marker[1] ?? '');
        }
    } else if (Array.isArray(value)) {
        value.forEach((entry) => holesIn(entry, holes));
    } else if (value !== null && typeof value === 'object') {
        Object.values(value).forEach((entry) => holesIn(entry, holes));
    }
    return holes;
};

/**
 * A copy of the props tree with one marker replaced by a value.
 */
export const withValue = (value, marker, replacement) => {
    if (value === marker) {
        return replacement;
    }
    if (Array.isArray(value)) {
        return value.map((entry) => withValue(entry, marker, replacement));
    }
    if (value !== null && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, withValue(entry, marker, replacement)]));
    }
    return value;
};

/**
 * Replace every marker in the rendered markup with its PHP, failing when the component altered one, or dropped one it may not drop.
 */
export const fillHoles = (rendered, holes, where, mayDrop = false) => {
    const filled = new Set();
    const html = rendered.replace(MARKERS, (marker, type, path, offset) => {
        if (!holes.has(path)) {
            return marker;
        }
        filled.add(path);

        // PHP swallows a line break directly after a closing tag, so one that follows a hole is written twice.
        const end = offset + marker.length;
        const lineBreak = rendered.slice(end, end + 2).match(/^\r?\n/)?.[0] ?? '';
        const holeType = holes.get(path);
        const isUrl = holeType === '' && AT_URL_START.test(rendered.slice(0, offset));
        return (isUrl ? phpForUrl : PHP_FOR_HOLE[holeType])(path) + lineBreak;
    });

    for (const path of holes.keys()) {
        if (!mayDrop && !filled.has(path)) {
            throw new BuildError(`${where} did not print prop \`${path}\` as given (it dropped or transformed it), so it cannot be filled in at runtime`);
        }
    }
    const leftover = html.match(MARKERS);
    if (leftover) {
        throw new BuildError(`${where} left the placeholder ${leftover[0]} in its markup, so a prop was transformed or that text is written literally at the call site`);
    }
    return html;
};

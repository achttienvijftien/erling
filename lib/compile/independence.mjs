/**
 * Samples whether the markup around a hole changes with the value put into it, which a part compiled once cannot allow.
 */
import { BuildError } from './build-error.mjs';
import { markerOf, withValue } from './holes.mjs';

// ponytail: a handful of samples is not a proof, so a component branching on one specific value passes; add a sample when a real component slips through.
// None of the texts needs HTML escaping, so the expected markup is the reference with the marker swapped for the text.
const EMPTY_TEXT = { description: 'the empty string', value: '' };
const SAMPLE_TEXTS = [
    EMPTY_TEXT,
    { description: 'a URL', value: 'https://example.org/page' },
    { description: 'a text with surrounding spaces', value: '  spaced  ' },
    { description: 'a long text', value: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.' },
];

// Holes other than text can receive several nodes, which must print exactly like their concatenation.
const SAMPLE_LIST = { description: 'a list of two items', value: ['AAA', 'BBB'], printed: 'AAABBB', isList: true };

// React marks the border between two texts in an island with a comment, which a value that is empty does not need.
const withoutBorders = (html) => html.replaceAll('<!-- -->', '');

/**
 * The markup a render produces, or a description of why it threw.
 */
const htmlOrError = async (render, component, props) => {
    try {
        return withoutBorders((await render(component, props)).html);
    } catch (error) {
        return `render threw: ${error.message}`;
    }
};

/**
 * Why a sample changed the markup around its hole, in the words of the build error.
 */
const reasonFor = (path, type, sample, printedAsString) => {
    const { description, isList = false } = sample;
    if (printedAsString) {
        return `uses \`${path}\` where only a string can go (an attribute, for example), so it cannot be Component::html(), raw() or slot() — pass a plain closure`;
    }
    if (isList) {
        return `handles the items in \`${path}\` one by one (it wraps, counts or clones them), so that prop cannot receive separately rendered content`;
    }
    // The one child of a component reaches it without the array around it.
    if (sample === EMPTY_TEXT && type === 'slot:' && path !== 'children') {
        return `renders different markup when \`${path}\` prints nothing — put the slot in an array, [Component::slot(…)], and leave the prop out with Component::when() if there can be nothing to print`;
    }
    if (sample === EMPTY_TEXT && type !== 'slot:') {
        return `renders different markup when \`${path}\` is ${description} — wrap the value in Component::optional() to leave that prop out when it is empty`;
    }
    return `renders different markup when \`${path}\` is ${description}, so that prop cannot be a runtime value — use Component::enum() for a fixed set of values, or a separate call site per shape`;
};

/**
 * Render the part again with each sample in each hole and fail when anything but the hole changes.
 */
export async function assertIndependent({ render, callSite, rendered, holes, where }) {
    const { component, props, filled } = callSite;

    for (const [path, type] of holes) {
        const marker = markerOf(path, type);
        const withHoleAs = (text) => withoutBorders(rendered.split(marker).join(text));
        const samples = (type === '' ? SAMPLE_TEXTS : [...SAMPLE_TEXTS, SAMPLE_LIST]).filter((sample) => sample !== EMPTY_TEXT || !filled.includes(path));

        for (const sample of samples) {
            const actual = await htmlOrError(render, component, withValue(props, marker, sample.value));
            if (actual === withHoleAs(sample.printed ?? sample.value)) {
                continue;
            }

            // React joins a list with commas wherever it needs a string.
            const printedAsString = actual === withHoleAs(String(sample.value));
            throw new BuildError(`${where} ${reasonFor(path, type, sample, printedAsString)}`);
        }
    }
}

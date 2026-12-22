/**
 * Ids a component makes with React's useId() or as a random UUID, which have to be new each time a part is rendered instead of fixed by the build.
 */
import { BuildError } from './build-error.mjs';

// Letters and digits only, because components strip the colons of React's own ids and add suffixes to them.
export const idMarker = (index) => `erlingid${index}x`;
const ID_MARKERS = /erlingid(\d+)x/g;

/**
 * The markup with every made id as a PHP variable, and the lines of PHP that give those variables an id unique on the page.
 */
export const fillIds = (html, where) => {
    const indexes = new Set();
    const filled = html.replace(ID_MARKERS, (marker, index) => {
        indexes.add(index);
        return `<?php echo $id${index}; ?>`;
    });

    if (/erlingid/i.test(filled)) {
        throw new BuildError(`${where} alters the id it makes with useId() or a random UUID, so the part cannot give it a new one each time`);
    }
    return { html: filled, idLines: [...indexes].map((index) => `$id${index} = wp_unique_id('erling-');`) };
};

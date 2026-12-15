/**
 * Prints the css a module adds to the document while it loads, as a JSON list on the last line, in a process of its own because a module adds its styles only the first time it is loaded.
 */
import './css-imports.mjs';
import { pathToFileURL } from 'node:url';

const styles = [];
const keep = (node) => {
    if (node.tagName === 'style') {
        styles.push(node);
    }
    return node;
};

// ponytail: stands in for only what style injectors use, give it more of the DOM when a package fails to load here.
globalThis.document = {
    head: { appendChild: keep, insertBefore: keep },
    createElement: (tagName) => ({ tagName, textContent: '', setAttribute() {}, appendChild(node) { this.textContent += node.textContent; } }),
    createTextNode: (textContent) => ({ textContent }),
};
// The window does not hold the document, which keeps React from taking this process for a browser.
globalThis.window = {};

try {
    await import(pathToFileURL(process.argv[2]).href);
} catch (error) {
    console.error(error.message);
    process.exit(1);
}

// A script may fill its style element after adding it, so the text is read once everything has loaded.
console.log(JSON.stringify(styles.map((style) => style.textContent)));

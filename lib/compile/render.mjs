/**
 * Renders a component to static markup with the consumer's React, noting whether it used icons and whether it needs the browser.
 */
import { isDescriptor } from './descriptors.mjs';
import { idMarker } from './ids.mjs';

const STATE_HOOKS = ['useState', 'useReducer', 'useEffect', 'useLayoutEffect', 'useSyncExternalStore'];

// React.createElement serves hand-written code and classic JSX output; the other three are what the automatic JSX runtime calls.
const ELEMENT_FACTORIES = [
    ['react', 'createElement'],
    ['react/jsx-runtime', 'jsx'],
    ['react/jsx-runtime', 'jsxs'],
    ['react/jsx-dev-runtime', 'jsxDEV'],
];

/**
 * Whether the element being created is a DOM element with an event handler, which static markup cannot carry.
 */
const hasEventHandler = (type, props) =>
    typeof type === 'string' && Object.entries(props ?? {}).some(([name, value]) => /^on[A-Z]/.test(name) && typeof value === 'function');

/**
 * Wrap React's state hooks and element factories so that, after a render, `seen` tells whether the component does something only a browser can.
 */
const watchBrowserBehaviour = (consumerRequire) => {
    // ponytail: hooks and handlers on a branch not rendered at build are unseen; render each variant or trace imports if that bites.
    // The wrappers stay on React's shared exports for the life of the process, which is one CLI run.
    const watch = { seen: false };
    const wrap = (specifier, name, isBrowserBehaviour) => {
        const moduleExports = consumerRequire(specifier);
        const original = moduleExports[name];
        // A production build of React exports jsxDEV as undefined.
        if (typeof original !== 'function') {
            return;
        }
        moduleExports[name] = (...args) => {
            watch.seen ||= isBrowserBehaviour(...args);
            return original(...args);
        };
    };
    STATE_HOOKS.forEach((hook) => wrap('react', hook, () => true));
    ELEMENT_FACTORIES.forEach(([specifier, factory]) => wrap(specifier, factory, hasEventHandler));
    return watch;
};

/**
 * Have React's useId() return markers, numbered from zero in every render so that rendering a component again gives the same markup, unless `byReact` is on.
 */
const markIds = (consumerRequire) => {
    const ids = { made: 0, byReact: false };
    const react = consumerRequire('react');
    const original = react.useId;
    react.useId = () => (ids.byReact ? original() : idMarker(ids.made++));
    return ids;
};

/**
 * The render function for one consumer: (component name, props) → { html, pkg, usedIcons, isIsland }.
 */
export async function createRenderer(consumer) {
    // The wrappers go on React's CommonJS exports before anything imports them, since an ESM import copies them once.
    const browserBehaviour = watchBrowserBehaviour(consumer.require);
    const ids = markIds(consumer.require);
    const { createElement } = await consumer.importModule('react');
    const { renderToStaticMarkup, renderToString } = await consumer.importModule('react-dom/server');

    /**
     * Turn a props tree into React values: descriptors become elements and icon names become icon elements.
     */
    const toReact = async (value, icons, used) => {
        if (isDescriptor(value)) {
            const [childName, childProps, ...childChildren] = value;
            const child = await consumer.resolveComponent(childName);
            return createElement(
                child.Component,
                Array.isArray(childProps) ? null : await toReact(childProps, icons, used),
                ...(await Promise.all(childChildren.map((entry) => toReact(entry, icons, used))))
            );
        }
        if (Array.isArray(value)) {
            return Promise.all(value.map((entry) => toReact(entry, icons, used)));
        }
        if (typeof value === 'string' && value.endsWith('Icon') && icons?.[value]) {
            used.icons = true;
            return createElement(icons[value]);
        }
        if (value !== null && typeof value === 'object') {
            const converted = {};
            for (const [key, entry] of Object.entries(value)) {
                converted[key] = await toReact(entry, icons, used);
            }
            return converted;
        }
        return value;
    };

    /**
     * The markup of an island as React in the browser takes it over: with its own ids, behind a prefix that is new in every rendered copy.
     */
    const renderIsland = (element) => {
        ids.byReact = true;
        try {
            return renderToString(element, { identifierPrefix: idMarker(0) });
        } finally {
            ids.byReact = false;
        }
    };

    return async function render(name, props) {
        const { Component, pkg } = await consumer.resolveComponent(name);
        const used = { icons: false };
        const { children, ...rest } = await toReact(props, await consumer.iconsFor(pkg), used);

        // Reset right before rendering, so only what this render does counts.
        browserBehaviour.seen = false;
        ids.made = 0;
        const element = createElement(Component, rest, ...[].concat(children ?? []));
        const html = renderToStaticMarkup(element);

        // A part is an island when rendering it called a state hook or put an event handler on a DOM element, however deep.
        const isIsland = browserBehaviour.seen;
        return { html: isIsland ? renderIsland(element) : html, pkg, usedIcons: used.icons, isIsland };
    };
}

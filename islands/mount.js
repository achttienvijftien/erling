/**
 * Islands runtime: mounts real components over the static markup inside every
 * [data-island] wrapper carrying an inline JSON props script, rebuilding nested
 * elements from the same descriptor shape the build renders
 * (["<package>/<Component>", {props}, ...children]).
 */
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';

/**
 * Run the mount callback once the element nears the viewport, falling back to
 * mounting immediately where IntersectionObserver is unavailable.
 */
export function whenVisible(element, mount) {
    if (typeof IntersectionObserver === 'undefined') {
        mount();
        return;
    }
    const observer = new IntersectionObserver(
        (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
                observer.disconnect();
                mount();
            }
        },
        { rootMargin: '200px' }
    );
    observer.observe(element);
}

/**
 * Mount every island this registry can resolve; islands of other consumers'
 * registries are left unclaimed for their own runtime.
 */
export function mountIslands(registry) {
    const resolve = (name) => {
        const segments = name.split('/');
        const exportName = segments.pop();
        return registry[segments.join('/')]?.[exportName];
    };

    const isDescriptor = (value) =>
        Array.isArray(value) &&
        typeof value[0] === 'string' &&
        value[0].includes('/') &&
        value[1] !== null &&
        typeof value[1] === 'object' &&
        (!Array.isArray(value[1]) || value[1].length === 0);

    const transform = (value) => {
        if (isDescriptor(value)) {
            const [name, props, ...children] = value;
            return createElement(resolve(name), Array.isArray(props) ? null : transform(props), ...children.map(transform));
        }
        if (Array.isArray(value)) {
            return value.map(transform);
        }
        if (value !== null && typeof value === 'object') {
            return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, transform(entry)]));
        }
        return value;
    };

    document.querySelectorAll('[data-island]').forEach((wrapper) => {
        const Component = resolve(wrapper.dataset.island);
        const propsScript = wrapper.querySelector(':scope > script[type="application/json"]');
        if (!Component || !propsScript || wrapper.dataset.islandMounted) {
            return;
        }
        wrapper.dataset.islandMounted = '1';
        whenVisible(wrapper, () => {
            const { children, ...props } = transform(JSON.parse(propsScript.textContent));
            createRoot(wrapper).render(createElement(Component, props, ...[].concat(children ?? [])));
        });
    });
}

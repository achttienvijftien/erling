/**
 * How components are referred to: "<package>/<Export>" names, and descriptors for elements nested in props.
 */
import { isDescriptor } from '../../islands/descriptor.js';

// "@scope/package/Button" → "@scope/package".
export const packageOf = (component) => component.split('/').slice(0, -1).join('/');

// "@scope/package" → "@scope", or null for an unscoped package.
export const scopeOf = (pkg) => (pkg.startsWith('@') ? pkg.split('/')[0] : null);

// "@scope/package" → "scope-package", used for file names and WordPress handles.
export const fileNameOf = (pkg) => pkg.replace('@', '').replaceAll('/', '-');

// The descriptor shape is defined once, next to the browser runtime that also reads it.
export { isDescriptor };

/**
 * Add the package of every nested element in a props tree to the set.
 */
export const collectPackages = (value, packages) => {
    if (isDescriptor(value)) {
        packages.add(packageOf(value[0]));
        collectPackages(value[1], packages);
        value.slice(2).forEach((child) => collectPackages(child, packages));
    } else if (Array.isArray(value)) {
        value.forEach((entry) => collectPackages(entry, packages));
    } else if (value !== null && typeof value === 'object') {
        Object.values(value).forEach((entry) => collectPackages(entry, packages));
    }
};

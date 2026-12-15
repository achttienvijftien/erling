/**
 * Makes Node read every css import as an empty module, for component bundles that import their stylesheet.
 */
import { register } from 'node:module';

register('data:text/javascript,' + encodeURIComponent('export async function load(url, context, next) { return url.endsWith(".css") ? { format: "module", shortCircuit: true, source: "" } : next(url, context); }'));

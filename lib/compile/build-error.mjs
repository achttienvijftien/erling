/**
 * A problem in the consumer's call sites or packages, reported by the CLI as one line without a stack trace.
 */
export class BuildError extends Error {
    name = 'BuildError';
}

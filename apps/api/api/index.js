// Vercel entry: re-export the rspack bundle built by `vercel-build` (nest build).
// The bundle inlines @repo/* workspace packages, so their raw TS sources never
// need to be resolved by Node at runtime.
export { default } from '../dist/main.js';

import { builtinModules, createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const nodeExternals = require('webpack-node-externals');
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default function (options, rspack) {
  return {
    ...options,
    // ForkTsChecker picks up the hoisted root TypeScript 7 (no JS API) and
    // fails; type checking runs separately via `check-types`.
    plugins: (options.plugins ?? []).filter(
      (p) => p?.constructor?.name !== 'ForkTsCheckerWebpackPlugin',
    ),
    externals: [
      nodeExternals({
        importType: 'module',
        // Bun hoists dependencies to the monorepo root, so scan it too;
        // otherwise every npm package (incl. optional deps) gets bundled.
        additionalModuleDirs: [path.resolve(__dirname, '../../node_modules')],
        // Bundle internal monorepo packages directly into main.js
        allowlist: [/^@repo\//],
      }),
      // Externalize Node built-in modules (path, url, buffer, node:sqlite, etc.)
      ({ request }, callback) => {
        if (!request) return callback();
        if (request.startsWith('node:') || builtinModules.includes(request)) {
          return callback(null, `module ${request}`);
        }
        callback();
      },
    ],
  };
}

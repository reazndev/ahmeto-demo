// The lab's own preview server: bundles src/lab.ts with esbuild on every request (always fresh, no
// watcher) and serves this folder. Nothing here touches the Angular app.
//
//   node mascot-lab/serve.mjs          → http://localhost:4300
//   PORT=4301 node mascot-lab/serve.mjs
//
// Detached:  setsid nohup node mascot-lab/serve.mjs > mascot-lab/.serve.log 2>&1 < /dev/null &

import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 4300;

const context = await esbuild.context({
  absWorkingDir: root,
  entryPoints: ['src/lab.ts'],
  outdir: 'dist',
  bundle: true,
  format: 'esm',
  // Splitting keeps three.js in its own chunk behind the dynamic import(), as it will be on the site.
  splitting: true,
  target: 'es2022',
  sourcemap: true,
  logLevel: 'info',
});

await context.serve({ servedir: root, host: '0.0.0.0', port });
console.log(`Pebble lab: http://localhost:${port}`);

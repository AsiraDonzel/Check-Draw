// Build the Perchance bundle for this project.
// Runs inside execute_js (a browser Worker with a global `fs` over the
// workspace) — it is not a Node script. esbuild-wasm bundles the TSX sources
// from the workspace filesystem; react / react-dom / chess.js / clsx stay
// external as esm.sh ESM URLs; the AI worker is inlined as a Blob worker;
// piece SVGs become data URLs. Output: dist/bundle.js + dist/game.css,
// which the generator's root index.html loads.
//
// To rebuild: run this file's contents via execute_js in the Perchance editor.

const root = 'src/chess-uno-hybrid-game';

const esbuild = (await import('https://esm.sh/esbuild-wasm@0.21.5?bundle')).default;
await esbuild.initialize({ wasmURL: 'https://esm.sh/esbuild-wasm@0.21.5/esbuild.wasm' });

const EXTERNALS = {
  react: 'https://esm.sh/react@19.2.6',
  'react/jsx-runtime': 'https://esm.sh/react@19.2.6/jsx-runtime',
  'react-dom': 'https://esm.sh/react-dom@19.2.6',
  'react-dom/client': 'https://esm.sh/react-dom@19.2.6/client',
  'chess.js': 'https://esm.sh/chess.js@1.4.0',
  clsx: 'https://esm.sh/clsx@2.1.1',
};

function joinPath(base, rel) {
  const out = [];
  for (const p of `${base}/${rel}`.split('/')) {
    if (p === '' || p === '.') continue;
    if (p === '..') out.pop();
    else out.push(p);
  }
  return out.join('/');
}
const dirOf = (p) => {
  const i = p.lastIndexOf('/');
  return i < 0 ? '' : p.slice(0, i);
};
async function exists(p) {
  try {
    await fs.stat(p);
    return true;
  } catch {
    return false;
  }
}
async function resolveLocal(importerDir, spec) {
  const clean = spec.split('?')[0];
  const base = clean.startsWith('/') ? clean.slice(1) : joinPath(importerDir || '', clean);
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.mjs`, `${base}/index.ts`, `${base}/index.tsx`];
  for (const c of candidates) if (await exists(c)) return c;
  throw new Error(`cannot resolve ${spec} from ${importerDir}`);
}
function toB64(bytes) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode(...bytes.subarray(i, i + CH));
  return btoa(s);
}

function makePlugin(workerCode) {
  return {
    name: 'perchance-fs',
    setup(build) {
      build.onResolve({ filter: /.*/ }, async (args) => {
        if (EXTERNALS[args.path]) return { path: EXTERNALS[args.path], external: true };
        if (args.path.startsWith('http')) return { path: args.path, external: true };
        const importerDir = args.importer ? dirOf(args.importer) : '';
        if (args.path.includes('?worker')) return { namespace: 'worker-inline', path: `/${args.path}` };
        const resolved = await resolveLocal(importerDir, args.path);
        if (resolved.endsWith('.css')) return { namespace: 'css-empty', path: `/${resolved}` };
        if (resolved.endsWith('.svg')) return { namespace: 'svg-data', path: `/${resolved}` };
        return { namespace: 'file', path: `/${resolved}` };
      });
      build.onLoad({ filter: /.*/, namespace: 'file' }, async (args) => {
        const text = await fs.readTextFile(args.path.replace(/^\//, ''));
        const loader = args.path.endsWith('.tsx') ? 'tsx' : args.path.endsWith('.ts') ? 'ts' : 'js';
        return { contents: text, loader };
      });
      build.onLoad({ filter: /.*/, namespace: 'css-empty' }, () => ({ contents: '', loader: 'js' }));
      build.onLoad({ filter: /.*/, namespace: 'svg-data' }, async (args) => {
        const bytes = await fs.readFile(args.path.replace(/^\//, ''));
        const url = `data:image/svg+xml;base64,${toB64(bytes)}`;
        return { contents: `export default ${JSON.stringify(url)};`, loader: 'js' };
      });
      if (workerCode !== undefined) {
        build.onLoad({ filter: /.*/, namespace: 'worker-inline' }, () => ({
          contents:
            `const __code = ${JSON.stringify(workerCode)};\n` +
            `export default class __InlineWorker extends Worker {\n` +
            `  constructor() { super(URL.createObjectURL(new Blob([__code], { type: 'text/javascript' })), { type: 'module' }); }\n` +
            `}\n`,
          loader: 'js',
        }));
      }
    },
  };
}

// 1) bundle the AI worker first so it can be inlined as a string
const workerResult = await esbuild.build({
  entryPoints: [`${root}/src/engine/ai.worker.ts`],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  write: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [makePlugin(undefined)],
});
const workerCode = new TextDecoder().decode(workerResult.outputFiles[0].contents);

// 2) bundle the app
const result = await esbuild.build({
  entryPoints: [`${root}/src/main.tsx`],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  jsx: 'automatic',
  write: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [makePlugin(workerCode)],
});
const bundleText = new TextDecoder().decode(result.outputFiles[0].contents);
await fs.writeTextFile(`${root}/dist/bundle.js`, bundleText);

// 3) stylesheet: project CSS minus the tailwind import (Tailwind itself is
//    loaded in the page via the @tailwindcss/browser CDN script)
let css = await fs.readTextFile(`${root}/src/index.css`);
css = css.replace(/^@import "tailwindcss";\s*\n/, '');
await fs.writeTextFile(`${root}/dist/game.css`, css);

return { bundleBytes: bundleText.length, workerBytes: workerCode.length, cssBytes: css.length };

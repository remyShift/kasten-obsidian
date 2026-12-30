import { realpathSync } from 'node:fs';
import { createRequire, isBuiltin } from 'node:module';
import { dirname, join } from 'node:path';
import { build, type Metafile, type Plugin } from 'esbuild';
import { licenceNotices } from './licences.ts';
import { ROOT } from './paths.ts';

const BROWSER_TARGET = 'es2022';
/** Marks a path already sent through `build.resolve`, which asks every plugin again. */
const RESOLVING = { resolving: true };
const EDITOR_OF_OBSIDIAN = [
  ...['autocomplete', 'commands', 'language', 'state', 'view'].map((part) => `@codemirror/${part}`),
  ...['common', 'highlight', 'lr'].map((part) => `@lezer/${part}`),
];
/**
 * What the markdown language takes of the one of HTML, without a parser: a tag stays plain text. An empty list is an
 * extension that adds nothing, which it hands to CodeMirror to complete a tag.
 */
const NO_HTML = `
  export const html = () => Object.assign([], { support: [], language: {} });
  export const htmlCompletionSource = () => null;
`;
const YAML_READER = `
  export { load } from './lib/loader.js';
  export { default as DEFAULT_SCHEMA } from './lib/schema/default.js';
  export { default as Type } from './lib/type.js';
`;

/** The namespace of the modules `reactByName` writes. */
export const REACT_BY_NAME = 'react-by-name';

export interface Bundle {
  code: string;
  metafile: Metafile;
}

export async function bundlePlugin(paneCss: string): Promise<Bundle> {
  const { outputFiles, metafile } = await build({
    absWorkingDir: ROOT,
    entryPoints: ['src/main.ts'],
    outfile: 'main.js',
    write: false,
    metafile: true,
    bundle: true,
    minify: true,
    charset: 'utf8',
    // `licenceNotices` already writes them, once each, at the top.
    legalComments: 'none',
    format: 'cjs',
    platform: 'node',
    target: BROWSER_TARGET,
    mainFields: ['module', 'main'],
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    external: ['obsidian', ...EDITOR_OF_OBSIDIAN],
    plugins: [
      nodeModules(),
      kastenSources(),
      reactByName(),
      oneReact(),
      yamlReader(),
      markdownAlone(),
      paneStylesheet(paneCss),
    ],
  });
  const [output] = Object.values(metafile.outputs);
  return { code: `${licenceNotices(output?.inputs ?? {})}\n${outputFiles[0]?.text ?? ''}`, metafile };
}

/**
 * Node's own modules stay outside, and one whose names are not used is left out: some of Kasten's modules hold functions
 * that read files beside the ones the plugin takes, and the plugin reads none (docs/adr/0009).
 */
function nodeModules(): Plugin {
  return {
    name: 'node-modules',
    setup({ onResolve }) {
      onResolve({ filter: /^(node:)?[a-z_/]+$/ }, ({ path }) =>
        isBuiltin(path) ? { path, external: true, sideEffects: false } : undefined,
      );
    },
  };
}

/**
 * Its modules are declared free of side effects: importing one only defines things, so one whose names are not used
 * is left out, and what it imports with it. That is what keeps the config's zod schemas out of the bundle.
 */
function kastenSources(): Plugin {
  const source = realpathSync(`${ROOT}/node_modules/@remyshift/kasten/src`);
  return {
    name: 'kasten-sources',
    setup({ onResolve, resolve }) {
      onResolve({ filter: /^(@\/|\.)/ }, async ({ path, importer, kind, resolveDir, pluginData }) => {
        const isAlias = path.startsWith('@/');
        if (pluginData === RESOLVING || (!isAlias && !importer.startsWith(source))) return undefined;
        const resolved = await resolve(isAlias ? `./${path.slice('@/'.length)}` : path, {
          kind,
          importer,
          resolveDir: isAlias ? source : resolveDir,
          pluginData: RESOLVING,
        });
        return { ...resolved, sideEffects: false };
      });
    },
  };
}

/** Kasten's cards and the plugin's own draw with the same React, even when Kasten is the local checkout with its own. */
function oneReact(): Plugin {
  return {
    name: 'one-react',
    setup({ onResolve, resolve }) {
      onResolve({ filter: /^react(-dom)?(\/|$)/ }, ({ path, kind, pluginData }) =>
        pluginData === RESOLVING ? undefined : resolve(path, { kind, resolveDir: ROOT, pluginData: RESOLVING }),
      );
    },
  };
}

/**
 * React is published as CommonJS, so every call to it goes through its module, `(0, react.useState)(...)`, more than a
 * thousand times. Its functions are taken out once, by name, and called alone. The module behind them is React's own
 * (docs/adr/0003).
 *
 * The names are read in its production build, the one bundled: `react` itself exports two more unless NODE_ENV says
 * production where the build runs, and `main.js` would depend on it (docs/adr/0007).
 */
function reactByName(): Plugin {
  const requireReact = createRequire(`${ROOT}/package.json`);
  const productionBuilds = join(dirname(requireReact.resolve('react')), 'cjs');
  return {
    name: 'react-by-name',
    setup({ onResolve, onLoad }) {
      onResolve({ filter: /^react(\/jsx-runtime)?$/ }, ({ path, kind }) =>
        kind === 'import-statement' ? { path, namespace: REACT_BY_NAME, sideEffects: false } : undefined,
      );
      onLoad({ filter: /.*/, namespace: REACT_BY_NAME }, ({ path }) => {
        const production = `${productionBuilds}/${path.replace('/', '-')}.production.js`;
        const names = Object.keys(requireReact(production) as object).filter((name) => /^[a-z]\w*$/i.test(name));
        return {
          contents: `const react = require('${path}');
            export default react;
            export const { ${names.join(', ')} } = react;`,
          resolveDir: ROOT,
        };
      });
    },
  };
}

/**
 * js-yaml comes as one module that reads and writes, of which nothing can be left out. Kasten only reads YAML, so what
 * it asks for is taken from the parts js-yaml is made of. A name missing here stops the build.
 */
function yamlReader(): Plugin {
  return {
    name: 'yaml-reader',
    setup({ onLoad }) {
      onLoad({ filter: /\/js-yaml\/dist\/js-yaml\.mjs$/ }, ({ path }) => ({
        contents: YAML_READER,
        resolveDir: dirname(dirname(path)),
      }));
    },
  };
}

/**
 * The markdown language of the panel's editor brings those of HTML, CSS and JavaScript, for the tags of a note: 139 KB
 * out of 185. They are left out (docs/adr/0026).
 */
function markdownAlone(): Plugin {
  return {
    name: 'markdown-alone',
    setup({ onLoad }) {
      onLoad({ filter: /\/@codemirror\/lang-html\/dist\/index\.js$/ }, () => ({ contents: NO_HTML }));
    },
  };
}

function paneStylesheet(css: string): Plugin {
  return {
    name: 'pane-stylesheet',
    setup({ onLoad }) {
      onLoad({ filter: /\/src\/pane\/pane\.css$/ }, () => ({ contents: css, loader: 'text' }));
    },
  };
}

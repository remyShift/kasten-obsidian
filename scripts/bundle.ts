import { realpathSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { dirname } from 'node:path';
import { build, type Metafile, type Plugin } from 'esbuild';
import { licenceNotices } from './licences.ts';
import { ROOT } from './paths.ts';

const BROWSER_TARGET = 'es2022';
/** Marks a path already sent through `build.resolve`, which asks every plugin again. */
const RESOLVING = { resolving: true };
const YAML_READER = `
  export { load } from './lib/loader.js';
  export { default as DEFAULT_SCHEMA } from './lib/schema/default.js';
  export { default as Type } from './lib/type.js';
`;

export interface Bundle {
  code: string;
  metafile: Metafile;
}

/** `main.js`: the plugin and the modules it takes from Kasten, React once, nothing of Obsidian or Node, their licences. */
export async function bundlePlugin(paneCss: string): Promise<Bundle> {
  const { outputFiles, metafile } = await build({
    absWorkingDir: ROOT,
    entryPoints: ['src/main.ts'],
    outfile: 'main.js',
    write: false,
    metafile: true,
    bundle: true,
    minify: true,
    format: 'cjs',
    platform: 'node',
    target: BROWSER_TARGET,
    mainFields: ['module', 'main'],
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    external: ['obsidian'],
    plugins: [nodeModules(), kastenSources(), oneReact(), yamlReader(), paneStylesheet(paneCss)],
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
 * `@/` is the `src` of Kasten's package (docs/adr/0003). Its modules are declared free of side effects: importing one
 * only defines things, so one whose names are not used is left out, and what it imports with it. That is what keeps
 * the config's zod schemas out of the bundle.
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

function paneStylesheet(css: string): Plugin {
  return {
    name: 'pane-stylesheet',
    setup({ onLoad }) {
      onLoad({ filter: /\/src\/pane\/pane\.css$/ }, () => ({ contents: css, loader: 'text' }));
    },
  };
}

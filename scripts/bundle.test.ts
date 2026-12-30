import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { bundlePlugin, REACT_BY_NAME, type Bundle } from './bundle.ts';
import { ROOT } from './paths.ts';
import { compileStylesheets } from './stylesheets.ts';

const MAX_SIZE_KB = 790;
const BYTES_PER_KB = 1024;
const OWN_RULE = '.pane { color: red }';

const EDITOR = /^@(codemirror|lezer)\//;

let bundle: Bundle;
let inputs: string[];
beforeAll(async () => {
  const { pane } = await compileStylesheets();
  bundle = await bundlePlugin(`${pane}\n${OWN_RULE}`);
  inputs = Object.keys(bundle.metafile.inputs);
});

function bundled(): string[] {
  const [output] = Object.values(bundle.metafile.outputs);
  return Object.entries(output?.inputs ?? {}).flatMap(([path, { bytesInOutput }]) => (bytesInOutput > 0 ? [path] : []));
}

describe('the bundle', () => {
  it("takes Kasten's own modules", () => {
    const sources = bundled();
    expect(sources.some((path) => path.endsWith('/src/vault-index/graph-changes.ts'))).toBe(true);
    expect(sources.some((path) => path.endsWith('/src/settings/settings.ts'))).toBe(true);
  });

  it('holds one copy of React', () => {
    const copies = new Set(inputs.flatMap((path) => /^.*node_modules\/react(?=\/)/.exec(path)?.[0] ?? []));
    expect([...copies]).toHaveLength(1);
  });

  it('holds one copy of dayjs, so the dates Kasten writes know the language the plugin teaches them', () => {
    const copies = new Set(inputs.flatMap((path) => /^.*node_modules\/dayjs(?=\/)/.exec(path)?.[0] ?? []));
    expect([...copies]).toHaveLength(1);
  });

  it('leaves out the config schemas and zod, which the plugin does not use (docs/adr/0003)', () => {
    expect(bundled().filter((path) => /node_modules\/zod\/|\/settings\/user-config\.ts$/.test(path))).toEqual([]);
  });

  it('takes the reader of YAML without its writer, which nothing asks for', () => {
    const taken = bundled().filter((path) => path.includes('/node_modules/js-yaml/'));
    expect(taken.some((path) => path.endsWith('/lib/loader.js'))).toBe(true);
    expect(taken.filter((path) => path.endsWith('/lib/dumper.js'))).toEqual([]);
  });

  it("leaves Next and Kasten's write side out", () => {
    expect(bundled().filter((path) => /node_modules\/next\/|\/authoring\/writer\.ts$/.test(path))).toEqual([]);
  });

  it('asks for nothing that reads a file, and starts programs for the archivist and git alone (docs/adr/0009, 0019, 0024)', () => {
    const asked = new Set([...bundle.code.matchAll(/\brequire\("([^"]+)"\)/g)].map(([, name]) => name));
    const allowed = ['node:child_process', 'node:path', 'node:sqlite', 'node:util', 'obsidian'];
    expect([...asked].filter((name) => !EDITOR.test(name ?? '')).toSorted()).toEqual(allowed);
    const starting = Object.entries(bundle.metafile.inputs).filter(
      ([path, { imports }]) => bundled().includes(path) && imports.some((asks) => asks.path === 'node:child_process'),
    );
    const files = starting.map(([path]) => path.split('/src/').at(-1));
    expect(files.toSorted()).toEqual([
      ...['archivist/claude-answerer.ts', 'archivist/mcp-client.ts', 'vault-index/git-history.ts'],
    ]);
  });

  it('edits a text with the CodeMirror of Obsidian, and brings the markdown language alone (docs/adr/0026)', () => {
    const asked = new Set([...bundle.code.matchAll(/\brequire\("(@[^"]+)"\)/g)].map(([, name]) => name));
    expect(asked).toContain('@codemirror/view');
    const brought = bundled().flatMap(
      (path) => /\/node_modules\/(@(?:codemirror|lezer)\/[^/]+)\//.exec(path)?.[1] ?? [],
    );
    expect([...new Set(brought)].toSorted()).toEqual([
      '@codemirror/lang-html',
      '@codemirror/lang-markdown',
      '@lezer/markdown',
    ]);
  });

  it('leaves out the language of HTML, of which the markdown one only finds a stand-in', () => {
    const [weight] = Object.values(bundle.metafile.outputs).flatMap(({ inputs: taken }) =>
      Object.entries(taken).flatMap(([path, { bytesInOutput }]) =>
        path.includes('/lang-html/') ? [bytesInOutput] : [],
      ),
    );
    expect(weight).toBeLessThan(100);
  });

  it('runs no code made from text (docs/adr/0009)', () => {
    expect(bundle.code).not.toMatch(/\beval\s*\(|\bnew Function\b/);
  });

  it('creates no script element, which Obsidian refuses in a plugin (docs/adr/0008)', () => {
    expect(bundle.code).not.toMatch(/createElement\(\s*["'`]script|<script/i);
  });

  it('carries the pane stylesheet as text', () => {
    expect(bundle.code).toContain(OWN_RULE);
  });

  it('loads no page of the web into the pane, but the model the user named (docs/adr/0019)', () => {
    const files = bundled().filter((path) => !path.startsWith(`${REACT_BY_NAME}:`));
    const calls = files.filter((path) => /\bfetch\(/.test(readFileSync(path, 'utf8')));
    expect(calls.map((path) => path.split('/src/').at(-1))).toEqual(['archivist/local-answerer.ts']);
  });

  it("has the classes of all it draws of Kasten's in the pane's stylesheet", () => {
    const styled = readFileSync(join(ROOT, 'scripts/pane-tailwind.pcss'), 'utf8');
    const drawn = bundled().flatMap((path) => /\/kasten\/src\/(features\/[^/]+)\/[^/]+\.tsx$/.exec(path)?.[1] ?? []);
    expect(drawn).not.toEqual([]);
    expect([...new Set(drawn)].filter((folder) => !styled.includes(`/src/${folder}'`))).toEqual([]);
  });

  it("has the classes of Kasten's two plugins in the pane's stylesheet, and none of the words of their tests", () => {
    const styled = readFileSync(join(ROOT, 'scripts/pane-tailwind.pcss'), 'utf8');
    const plugins = new Set(bundled().flatMap((path) => /@kasten-plugins\/([^/]+)\/src\//.exec(path)?.[1] ?? []));
    expect([...plugins].toSorted()).toEqual(['timetable', 'tracking']);
    for (const plugin of plugins) expect(styled).toContain(`@kasten-plugins/${plugin}/src'`);
  });

  it("calls React's functions by their name alone, not through the module each time", () => {
    expect(bundle.code).not.toMatch(/\(0,\s*[\w$]+\.(?:jsxs?|use[A-Z]\w*)\)/);
  });

  it("takes the names of React's production build, whatever NODE_ENV the build runs with (docs/adr/0007)", () => {
    expect(bundle.code).toContain('useEffectEvent');
    expect(bundle.code).not.toContain('captureOwnerStack');
  });

  it('writes accents as they are, not as escapes twice as long', () => {
    expect(bundle.code).toContain('é');
    expect(bundle.code).not.toMatch(/\\xE9/i);
  });

  it('stays small, with the stylesheet it is built with', () => {
    expect(Buffer.byteLength(bundle.code) / BYTES_PER_KB).toBeLessThan(MAX_SIZE_KB);
  });
});

import { beforeAll, describe, expect, it } from 'vitest';
import { bundlePlugin, type Bundle } from './bundle.ts';

const MAX_SIZE_KB = 600;

let bundle: Bundle;
let inputs: string[];
beforeAll(async () => {
  bundle = await bundlePlugin('.pane { color: red }');
  inputs = Object.keys(bundle.metafile.inputs);
});

/** The modules whose code ends up in the bundle, unlike those esbuild only read. */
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

  it('asks for nothing that reads a file or starts a program (docs/adr/0009)', () => {
    const asked = new Set([...bundle.code.matchAll(/\brequire\("([^"]+)"\)/g)].map(([, name]) => name));
    expect([...asked].toSorted()).toEqual(['node:path', 'node:sqlite', 'node:util', 'obsidian']);
  });

  it('runs no code made from text (docs/adr/0009)', () => {
    expect(bundle.code).not.toMatch(/\beval\s*\(|\bnew Function\b/);
  });

  it('creates no script element, which Obsidian refuses in a plugin (docs/adr/0008)', () => {
    expect(bundle.code).not.toMatch(/createElement\(\s*["'`]script|<script/i);
  });

  it('carries the pane stylesheet as text', () => {
    expect(bundle.code).toContain('.pane { color: red }');
  });

  it('stays small', () => {
    expect(bundle.code.length / 1024).toBeLessThan(MAX_SIZE_KB);
  });
});

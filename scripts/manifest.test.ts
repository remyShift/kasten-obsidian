import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ROOT } from './paths.ts';

const read = (file: string) => JSON.parse(readFileSync(`${ROOT}/${file}`, 'utf8')) as Record<string, unknown>;
const manifest = read('manifest.json');

describe("the plugin's manifest", () => {
  it('names the version package.json does', () => {
    expect(manifest.version).toBe(read('package.json').version);
  });

  it('gives its version as Obsidian reads it, x.y.z and nothing after', () => {
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('has a description the community directory takes', () => {
    expect(manifest.description).toMatch(/^[A-Z].{9,248}\.$/);
    expect(manifest.description).not.toMatch(/obsidian|kasten|plugin/i);
  });

  it('asks for the Obsidian the specs run in (docs/adr/0014)', () => {
    const [, version] = /OBSIDIAN_VERSION=(\S+)/.exec(readFileSync(`${ROOT}/e2e/container/Dockerfile`, 'utf8')) ?? [];
    expect(manifest.minAppVersion).toBe(version);
  });

  it('keeps off mobile, where Node does not exist', () => {
    expect(manifest.isDesktopOnly).toBe(true);
  });
});

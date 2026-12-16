import { mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { describeKasten, linkLocalKasten, linkNpmKasten } from './use-kasten.ts';

let root: string;
let checkout: string;

function writePackage(folder: string, content: Record<string, unknown>) {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'package.json'), JSON.stringify(content));
}

/** A repository as pnpm leaves it, beside a checkout of Kasten. */
beforeEach(() => {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'use-kasten-')));
  root = join(parent, 'kasten-obsidian');
  checkout = join(parent, 'kasten');
  writePackage(checkout, { name: '@remyshift/kasten', version: '0.7.0' });
  mkdirSync(join(checkout, 'src'));
  writePackage(root, { dependencies: { '@remyshift/kasten': '0.6.0' } });
  const inStore = 'node_modules/.pnpm/@remyshift+kasten@0.6.0_react@19.3.1/node_modules/@remyshift/kasten';
  writePackage(join(root, inStore), { name: '@remyshift/kasten', version: '0.6.0' });
  mkdirSync(join(root, 'node_modules/@remyshift'), { recursive: true });
  symlinkSync(join(root, inStore), join(root, 'node_modules/@remyshift/kasten'));
});

const versionInUse = () =>
  (JSON.parse(readFileSync(join(root, 'node_modules/@remyshift/kasten/package.json'), 'utf8')) as { version: string })
    .version;

describe('the Kasten the plugin builds from', () => {
  it('is the one npm published until told otherwise', () => {
    expect(describeKasten(root)).toBe('Kasten 0.6.0, from npm');
  });

  it('can be a checkout on this machine, then the npm one again', () => {
    linkLocalKasten(root, checkout);
    expect(versionInUse()).toBe('0.7.0');
    expect(describeKasten(root)).toBe(`Kasten 0.7.0, from the local folder ${checkout}`);
    linkNpmKasten(root);
    expect(versionInUse()).toBe('0.6.0');
    expect(describeKasten(root)).toBe('Kasten 0.6.0, from npm');
  });

  it('changes no file git follows', () => {
    const before = readFileSync(join(root, 'package.json'), 'utf8');
    linkLocalKasten(root, checkout);
    expect(readFileSync(join(root, 'package.json'), 'utf8')).toBe(before);
  });

  it('is never a folder that holds something else', () => {
    writePackage(checkout, { name: 'another-package', version: '1.0.0' });
    expect(() => linkLocalKasten(root, checkout)).toThrow(/is not a checkout of Kasten/);
    expect(() => linkLocalKasten(root, join(checkout, 'missing'))).toThrow(/is not a checkout of Kasten/);
    expect(versionInUse()).toBe('0.6.0');
  });
});

import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { bundlePlugin } from './bundle.ts';
import { licenceNotices } from './licences.ts';

const MIT_TEXT = 'Permission is hereby granted, free of charge';
const ISC_TEXT = 'Permission to use, copy, modify, and/or distribute this software';

function packageUnder(licence: string): string {
  const folder = join(mkdtempSync(join(tmpdir(), 'kasten-licences-')), 'node_modules', 'some-library');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: 'some-library', version: '1.2.3' }));
  writeFileSync(join(folder, 'LICENSE'), licence);
  return folder;
}

describe('the licence notices at the top of main.js', () => {
  let head: string;
  let rest: string;
  beforeAll(async () => {
    const { code } = await bundlePlugin('');
    head = code.slice(0, code.indexOf('*/'));
    rest = code.slice(head.length);
  });

  it.each([
    ['@remyshift/kasten', 'Rémy (remyShift)'],
    ['react', 'Meta Platforms, Inc. and affiliates.'],
    ['react-dom', 'Meta Platforms, Inc. and affiliates.'],
    ['scheduler', 'Meta Platforms, Inc. and affiliates.'],
    ['js-yaml', 'Vitaly Puzrin'],
    ['picomatch', 'Jon Schlinkert.'],
    ['dayjs', 'iamkun'],
  ])('name %s and its copyright', (name, holder) => {
    const notice = head.split('\n').find((line) => line.startsWith(`${name} `));
    expect(notice).toContain('Copyright');
    expect(notice).toContain(holder);
  });

  it("are the only ones: those React's files carry are not repeated at the end", () => {
    expect(rest).not.toContain('@license');
  });

  it("name Tailwind, whose rules come with the pane's stylesheet", () => {
    expect(head).toMatch(/^tailwindcss .*Tailwind Labs, Inc\.$/m);
  });

  it('leave out what only the build and the tests use', () => {
    expect(head).not.toMatch(/^(esbuild|postcss|vitest|zod|argparse) /m);
  });

  it.each([
    ['d3-force', 'Mike Bostock'],
    ['d3-quadtree', 'Mike Bostock'],
    ['d3-dispatch', 'Mike Bostock'],
    ['d3-timer', 'Mike Bostock'],
  ])('name %s among those under the ISC licence, after those under the MIT one', (name, holder) => {
    const underIsc = head.slice(head.indexOf(MIT_TEXT));
    const notice = underIsc.split('\n').find((line) => line.startsWith(`${name} `));
    expect(notice).toContain('Copyright');
    expect(notice).toContain(holder);
  });

  it.each([MIT_TEXT, ISC_TEXT])('give the text of each licence once: %s', (text) => {
    expect(head.split(text)).toHaveLength(2);
  });
});

describe('a library under another licence', () => {
  it('stops the build, rather than leave under a notice that is not its own', () => {
    const folder = packageUnder('Apache License\nVersion 2.0, January 2004\n');
    expect(() => licenceNotices({ [`${folder}/index.js`]: { bytesInOutput: 10 } })).toThrow(/some-library/);
  });

  it('does not count when none of its code is in the bundle', () => {
    const folder = packageUnder('Apache License\nVersion 2.0, January 2004\n');
    expect(licenceNotices({ [`${folder}/index.js`]: { bytesInOutput: 0 } })).not.toContain('some-library');
  });
});

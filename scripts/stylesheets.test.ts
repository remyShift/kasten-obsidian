import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from './paths.ts';
import { compileStylesheets, splitStylesheet, type Stylesheets } from './stylesheets.ts';

describe("Kasten's stylesheet in a shadow root", () => {
  it('styles the host and the page where the site styles its document', () => {
    const css = `:root[data-theme='dark'] { --ink: white } html { line-height: normal } body { color: red }`;
    expect(splitStylesheet(css).pane).toBe(
      `:host([data-theme='dark']) { --ink: white } :host { line-height: normal } .kasten-page { color: red }`,
    );
  });

  it('keeps the selectors Tailwind already writes for both', () => {
    const css = ':root, :host { --ink: black }';
    expect(splitStylesheet(css).pane).toBe(css);
  });

  it('gives the document the rules a shadow root ignores, wherever they are', () => {
    const property = `@property --tw-x { syntax: '*'; inherits: false }`;
    const { pane, document } = splitStylesheet(`.card { color: red } ${property}`);
    expect(pane.trim()).toBe('.card { color: red }');
    expect(document).toBe(property);
  });

  it.each([
    ['a selector of the document it does not know', `html.reading .card { color: red }`],
    ['a breakpoint that follows the window', `@media (width < 761px) { .card { color: red } }`],
    ['a breakpoint of the other way round', `@media (min-width: 761px) { .card { color: red } }`],
  ])('refuses %s', (_, css) => {
    expect(() => splitStylesheet(css)).toThrow(/would not work in the pane/);
  });

  it('leaves the conditions that are not about width', () => {
    const css = '@media (prefers-reduced-motion: reduce) { .card { color: red } }';
    expect(splitStylesheet(css).pane).toBe(css);
  });
});

describe('the stylesheets of the repository', () => {
  const listed = ['ls-files', '--cached', '--others', '--exclude-standard', '*.css'];
  const names = execFileSync('git', listed, { cwd: ROOT, encoding: 'utf8' }).trim().split('\n');

  it.each(names)("hold nothing Obsidian's review warns about in %s (docs/adr/0007)", (name) => {
    const warned: string[] = [];
    postcss.parse(readFileSync(join(ROOT, name), 'utf8')).walk((node) => {
      if (node.type === 'atrule') warned.push(`@${node.name}`);
      if (node.type === 'decl' && (node.prop === 'all' || node.important)) warned.push(node.toString());
    });
    expect(warned).toEqual([]);
  });
});

describe('the compiled stylesheets', () => {
  let stylesheets: Stylesheets;
  beforeAll(async () => {
    stylesheets = await compileStylesheets();
  });

  it("carry Kasten's tokens, primitives and dark colours into the pane", () => {
    expect(stylesheets.pane).toContain('--color-desk:');
    expect(stylesheets.pane).toContain('.eyebrow');
    expect(stylesheets.pane).toMatch(/:host\(\[data-theme=["']?dark["']?\]\)/);
  });

  it('make the breakpoints follow the pane, the narrowest last', () => {
    const widths = [...stylesheets.pane.matchAll(/@container\s*\(width\s*<\s*(\d+)px\)/g)].map(([, width]) =>
      Number(width),
    );
    expect(widths.length).toBeGreaterThan(0);
    expect(widths).toEqual(widths.toSorted((first, second) => second - first));
  });

  it("only name things in Obsidian's document, and style nothing there but the plugin's own view", () => {
    const named = new Set(['property', 'font-face']);
    const styled: string[] = [];
    postcss.parse(stylesheets.document).each((node) => {
      if (node.type === 'rule') styled.push(node.selector);
      else if (node.type === 'atrule') expect(named).toContain(node.name);
    });
    expect(styled).toEqual(['.view-content.kasten-view']);
  });

  it('bring each typeface with its licence', () => {
    for (const family of ['Courier Prime', 'Space Grotesk', 'Source Serif 4', 'Caveat']) {
      expect(stylesheets.document).toMatch(new RegExp(`font-family:\\s*["']?Kasten ${family}`));
      expect(stylesheets.pane).toContain(`Kasten ${family}`);
    }
    expect(stylesheets.document).toContain('SIL OPEN FONT LICENSE Version 1.1');
    expect(stylesheets.document).toContain("with Reserved Font Name 'Source'");
    expect(stylesheets.document).toContain('The Caveat Project Authors');
  });
});

import { readFile } from 'node:fs/promises';
import tailwindcss from '@tailwindcss/postcss';
import { transform } from 'esbuild';
import postcss, { type AtRule, type Rule } from 'postcss';
import { fontFaces, fontLicence } from './fonts.ts';
import { ROOT } from './paths.ts';

const PANE_CSS = `${ROOT}/scripts/pane-tailwind.pcss`;
const DOCUMENT_CSS = `${ROOT}/src/pane/document.css`;

export interface Stylesheets {
  /** Goes into the pane's shadow root. */
  pane: string;
  /** `styles.css`, which Obsidian loads into its own document. */
  document: string;
}

/** Kasten's stylesheet and the pane's, limited to the classes the pane uses, then split in two (docs/adr/0004). */
export async function compileStylesheets(): Promise<Stylesheets> {
  const source = await readFile(PANE_CSS, 'utf8');
  const tailwind = tailwindcss({ base: ROOT, optimize: false });
  const { css } = await postcss([tailwind]).process(source, { from: PANE_CSS });
  const { pane, document } = splitStylesheet(css);
  const ownRules = await readFile(DOCUMENT_CSS, 'utf8');
  return {
    pane: await minified(pane),
    document: `${fontLicence()}\n${await minified([document, fontFaces(), ownRules].join('\n'))}`,
  };
}

/** What the site writes for its document, and what stands for it in the pane. */
const PANE_SELECTORS = new Map([
  [":root[data-theme='dark']", ":host([data-theme='dark'])"],
  ['html', ':host'],
  ['body', '.kasten-page'],
]);
/** Tailwind writes its own rules for both: the first selector matches nothing in a shadow root, the second does. */
const ROOT_AND_HOST = /(?:^|,)\s*:host\s*(?:,|$)/;
const NAMES_THE_DOCUMENT = /(?:^|[\s>+~(])(?::root|html|body)(?![\w-])/;

/**
 * A shadow root ignores `@property`, which goes to the document: it names things and styles nothing. The rules for
 * `html` and `body` go to what stands for them in the pane. Anything else the pane could not follow stops the build,
 * so a change in Kasten's stylesheet is seen here rather than in Obsidian.
 */
export function splitStylesheet(css: string): Stylesheets {
  const pane = postcss.parse(css);
  const document = postcss.root();
  pane.walkAtRules('property', (rule) => {
    document.append(rule.remove());
  });
  pane.walkRules(aimAtPane);
  pane.walkAtRules('media', refuseWindowWidth);
  return { pane: pane.toString(), document: document.toString().trim() };
}

function aimAtPane(rule: Rule): void {
  if (ROOT_AND_HOST.test(rule.selector)) return;
  const selectors = rule.selectors.map((selector) => PANE_SELECTORS.get(selector) ?? selector);
  const unknown = selectors.find((selector) => NAMES_THE_DOCUMENT.test(selector));
  if (unknown) throw wontWork(`the selector "${unknown}" is the document's`);
  if (selectors.some((selector, position) => selector !== rule.selectors[position])) {
    rule.replaceWith(rule.clone({ selectors }));
  }
}

function refuseWindowWidth(rule: AtRule): void {
  if (rule.params.includes('width')) throw wontWork(`"@media ${rule.params}" follows the window`);
}

const wontWork = (reason: string) => new Error(`A rule of the stylesheet would not work in the pane: ${reason}`);

async function minified(css: string): Promise<string> {
  const { code } = await transform(css, { loader: 'css', minify: true });
  return code;
}

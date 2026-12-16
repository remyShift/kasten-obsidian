import { readFileSync } from 'node:fs';
import { ROOT } from './paths.ts';

interface Typeface {
  /** A name of the plugin's own: another plugin may bring the same typeface in another version. */
  family: string;
  /** The npm package that holds the files, at the exact version `package.json` names. */
  fontPackage: string;
  /** Latin only, like the site: every other character falls back on the next typeface. */
  files: { weight: string; file: string }[];
  /** When the package's licence does not name the typeface's authors: the notice written in the font file. */
  copyright?: string;
}

const TYPEFACES: Typeface[] = [
  {
    family: 'Kasten Courier Prime',
    fontPackage: '@fontsource/courier-prime',
    files: [
      { weight: '400', file: 'courier-prime-latin-400-normal.woff2' },
      { weight: '700', file: 'courier-prime-latin-700-normal.woff2' },
    ],
  },
  {
    family: 'Kasten Space Grotesk',
    fontPackage: '@fontsource/space-grotesk',
    files: [
      { weight: '500', file: 'space-grotesk-latin-500-normal.woff2' },
      { weight: '700', file: 'space-grotesk-latin-700-normal.woff2' },
    ],
  },
  {
    family: 'Kasten Source Serif 4',
    fontPackage: '@fontsource-variable/source-serif-4',
    files: [{ weight: '200 900', file: 'source-serif-4-latin-wght-normal.woff2' }],
    copyright:
      "Copyright 2014 - 2021 Adobe Systems Incorporated (http://www.adobe.com/), with Reserved Font Name 'Source'.",
  },
  {
    family: 'Kasten Caveat',
    fontPackage: '@fontsource/caveat',
    files: [
      { weight: '600', file: 'caveat-latin-600-normal.woff2' },
      { weight: '700', file: 'caveat-latin-700-normal.woff2' },
    ],
  },
];

const LICENCE_START = 'This Font Software is licensed under the SIL Open Font License';

/** Obsidian installs `styles.css` alone: the files are written into it. */
export function fontFaces(): string {
  return TYPEFACES.flatMap(({ family, fontPackage, files }) =>
    files.map(({ weight, file }) => {
      const base64 = readFileSync(`${ROOT}/node_modules/${fontPackage}/files/${file}`, 'base64');
      return `@font-face { font-family: '${family}'; font-style: normal; font-weight: ${weight}; font-display: swap; src: url(data:font/woff2;base64,${base64}) format('woff2'); }`;
    }),
  ).join('\n');
}

/** The licence asks that every copy of the typefaces carries their copyright notices and its text. */
export function fontLicence(): string {
  const licences = TYPEFACES.map(({ fontPackage, copyright }) => readLicence(fontPackage, copyright));
  const [text] = new Set(licences.map((licence) => licence.text));
  const notices = TYPEFACES.map(({ family }, position) => `${family}: ${licences[position]?.notice}`);
  return `/*!\nTypefaces in this file:\n\n${notices.join('\n')}\n\n${text}\n*/`;
}

function readLicence(fontPackage: string, copyright?: string): { notice: string; text: string } {
  const licence = readFileSync(`${ROOT}/node_modules/${fontPackage}/LICENSE`, 'utf8');
  const start = licence.indexOf(LICENCE_START);
  if (start === -1) throw new Error(`The licence of ${fontPackage} is not the Open Font License any more`);
  return { notice: copyright ?? licence.slice(0, start).trim(), text: licence.slice(start).trim() };
}

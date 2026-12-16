import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Metafile } from 'esbuild';
import { ROOT } from './paths.ts';

type BundledModules = Metafile['outputs'][string]['inputs'];

/**
 * Named whatever the modules say: Kasten is outside `node_modules` when it is the local checkout, and Tailwind's rules
 * come inside the pane's stylesheet.
 */
const ALWAYS_BUNDLED = ['@remyshift/kasten', 'tailwindcss'].map((name) => `${ROOT}/node_modules/${name}`);
const PACKAGE_FOLDER = /^.*node_modules\/(?:@[^/]+\/)?[^/]+(?=\/)/;
const LICENCE_START = 'Permission is hereby granted, free of charge';

/**
 * The MIT licence asks that every copy of the libraries carries their copyright notices and its text, and Obsidian
 * installs `main.js` without any file beside it to hold them.
 */
export function licenceNotices(modules: BundledModules): string {
  const bundled = Object.entries(modules).flatMap(([path, { bytesInOutput }]) =>
    bytesInOutput > 0 ? (PACKAGE_FOLDER.exec(path) ?? []) : [],
  );
  const licences = [...ALWAYS_BUNDLED, ...bundled].map(readLicence);
  const notices = new Set(licences.map(({ notice }) => notice).toSorted());
  const [text] = licences.map((licence) => licence.text);
  return `/*!\nLibraries in this file:\n\n${[...notices].join('\n')}\n\nEach is under the MIT licence:\n\n${text}\n*/`;
}

function readLicence(folder: string): { notice: string; text: string } {
  const packageDir = resolve(ROOT, folder);
  const { name, version } = JSON.parse(readFileSync(`${packageDir}/package.json`, 'utf8')) as Record<string, string>;
  const licence = readFileSync(`${packageDir}/LICENSE`, 'utf8');
  const start = licence.indexOf(LICENCE_START);
  const copyright = /^Copyright.*$/m.exec(licence)?.[0];
  if (start === -1 || !copyright)
    throw new Error(`${name} is not under the MIT licence: its own has to be written too`);
  return { notice: `${name} ${version}: ${copyright.trim()}`, text: licence.slice(start).trim() };
}

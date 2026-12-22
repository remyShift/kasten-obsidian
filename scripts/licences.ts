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
/** The licences the build knows how to carry, each found by how its text starts. */
const LICENCES = [
  { name: 'MIT', start: 'Permission is hereby granted, free of charge' },
  { name: 'ISC', start: 'Permission to use, copy, modify, and/or distribute this software' },
];

/**
 * Both licences ask that every copy of the libraries carries their copyright notices and its text, and Obsidian
 * installs `main.js` without any file beside it to hold them.
 */
export function licenceNotices(modules: BundledModules): string {
  const bundled = Object.entries(modules).flatMap(([path, { bytesInOutput }]) =>
    bytesInOutput > 0 ? (PACKAGE_FOLDER.exec(path) ?? []) : [],
  );
  const licences = [...ALWAYS_BUNDLED, ...bundled].map(readLicence);
  const sections = LICENCES.flatMap(({ name }) => {
    const under = licences.filter((licence) => licence.name === name);
    const [first] = under;
    const notices = new Set(under.map(({ notice }) => notice).toSorted());
    return first ? [`Under the ${name} licence:\n\n${[...notices].join('\n')}\n\n${first.text}`] : [];
  });
  return `/*!\nLibraries in this file.\n\n${sections.join('\n\n')}\n*/`;
}

function readLicence(folder: string): { name: string; notice: string; text: string } {
  const packageDir = resolve(ROOT, folder);
  const { name, version } = JSON.parse(readFileSync(`${packageDir}/package.json`, 'utf8')) as Record<string, string>;
  const licence = readFileSync(`${packageDir}/LICENSE`, 'utf8');
  const known = LICENCES.find(({ start }) => licence.includes(start));
  const copyright = /^Copyright.*$/m.exec(licence)?.[0];
  if (!known || !copyright)
    throw new Error(`${name} is under neither the MIT nor the ISC licence: its own has to be written too`);
  return {
    name: known.name,
    notice: `${name} ${version}: ${copyright.trim()}`,
    text: licence.slice(licence.indexOf(known.start)).trim(),
  };
}

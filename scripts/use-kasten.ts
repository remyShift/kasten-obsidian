import { existsSync, globSync, readFileSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from './paths.ts';

/**
 * Points the plugin at a Kasten on this machine, or back at the one from npm (docs/adr/0003). It only moves the link in
 * `node_modules`, which git ignores: nothing of it can be committed, and CI installs the version `package.json` names.
 */

const PACKAGE = '@remyshift/kasten';
const DEFAULT_CHECKOUT = '../kasten';
const USAGE = `Usage: pnpm kasten local [folder, ${DEFAULT_CHECKOUT} by default] | pnpm kasten npm`;

const linkIn = (root: string) => join(root, 'node_modules', PACKAGE);

export function linkLocalKasten(root: string, checkout: string): void {
  if (!existsSync(join(checkout, 'src')) || readPackage(checkout).name !== PACKAGE) {
    throw new Error(`${checkout} is not a checkout of Kasten`);
  }
  link(root, checkout);
}

export function linkNpmKasten(root: string): void {
  const version = readPackage(root).dependencies?.[PACKAGE];
  const inStore = `node_modules/.pnpm/${PACKAGE.replace('/', '+')}@${version}*/node_modules/${PACKAGE}`;
  const [installed] = globSync(inStore, { cwd: root });
  if (!installed) throw new Error(`Kasten ${version} is not installed: run pnpm install`);
  link(root, join(root, installed));
}

export function describeKasten(root: string): string {
  const folder = realpathSync(linkIn(root));
  const { version } = readPackage(folder);
  const isFromNpm = folder.startsWith(join(realpathSync(root), 'node_modules'));
  return `Kasten ${version}, ${isFromNpm ? 'from npm' : `from the local folder ${folder}`}`;
}

function link(root: string, target: string): void {
  // Only the link goes, never what it points at.
  rmSync(linkIn(root), { force: true });
  symlinkSync(target, linkIn(root));
}

interface PackageFile {
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
}

function readPackage(folder: string): PackageFile {
  return JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as PackageFile;
}

if (import.meta.main) {
  const [source, folder = DEFAULT_CHECKOUT] = parseArgs({ allowPositionals: true }).positionals;
  if (source === 'local') linkLocalKasten(ROOT, resolve(ROOT, folder));
  else if (source === 'npm') linkNpmKasten(ROOT);
  else if (source !== undefined) throw new Error(USAGE);
  console.log(describeKasten(ROOT));
}

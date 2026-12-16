import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { bundlePlugin } from './bundle.ts';
import { ROOT } from './paths.ts';
import { compileStylesheets } from './stylesheets.ts';
import { describeKasten } from './use-kasten.ts';

/** `dist/` holds the three files Obsidian installs, and nothing else. */
const OUT = `${ROOT}/dist`;
const BYTES_PER_KB = 1024;

const stylesheets = await compileStylesheets();
const { code } = await bundlePlugin(stylesheets.pane);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
writeFileSync(`${OUT}/main.js`, code);
writeFileSync(`${OUT}/styles.css`, stylesheets.document);
copyFileSync(`${ROOT}/manifest.json`, `${OUT}/manifest.json`);

const inKb = (text: string) => `${Math.round(Buffer.byteLength(text) / BYTES_PER_KB)} KB`;
console.log(`main.js ${inKb(code)}, styles.css ${inKb(stylesheets.document)}, built from ${describeKasten(ROOT)}`);

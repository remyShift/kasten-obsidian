# The plugin builds from Kasten's npm package, unchanged

The plugin shows the same desk as Kasten's site and reads the vault by the same rules, so it bundles Kasten's own modules. They come from `@remyshift/kasten` on npm, at an exact version, since nothing in its sources is a stable API (Kasten's ADR 0038). The build resolves `@/` to the package's `src` and replaces none of Kasten's modules. Whatever the plugin cannot use as it is gets changed in Kasten, then released.

Most of Kasten's config is checked by zod schemas, and the module that holds them is imported by the one that resolves the settings. Bundled naively, zod brings 444 KB and more than doubles `main.js`. The build declares Kasten's modules free of side effects: importing one only defines things. esbuild then leaves out a module none of whose names are used, along with what it imports. The plugin calls `resolveSettings` and never parses a config file, so the schemas go, and zod with them: `main.js` weighs 583 KB, of which React is 217, the pane's stylesheet 51, Kasten's strings, in both languages and for the pages drawn here, 29, and the licence notices (0007) 3. The board and the timeline bring the code of their panel with them, and the corkboard d3-force; the drawers and the registers weigh 22. js-yaml is published as one module that reads and writes, where Kasten only reads: the build takes the parts that read, and leaves out the 10 KB that write.

React is published as CommonJS, and esbuild calls each of its functions through the module, `(0, react.useState)(...)`, more than a thousand times. The build puts a module of names in front of it (`reactByName`, in `scripts/bundle.ts`): the functions are taken out of React once, then called alone. It is not a stand-in, since React's own code runs behind it, and a name React does not export still stops the build. With accents written as they are rather than escaped, and React's licence comments left out since the notices at the top carry them (0007), `main.js` goes from 787 to 768 KB.

## Considered Options

- **Copying `resolveSettings` into the plugin:** rejected. The two would drift apart, over the one function that says which notes are left out.
- **Replacing zod with a stand-in at build time:** rejected. It breaks silently the day a schema is used for real. Two libraries have one all the same: js-yaml, cut to the parts that read, and the language of HTML that CodeMirror's markdown brings (0026).
- **Asking Kasten to declare `"sideEffects": false` in its `package.json`:** possible later. It says the same thing in the right place, but the site does not need it.
- **`pnpm link` to work on both repositories:** rejected. It writes the local path in files git follows.

## Consequences

- The defaults of the config are written in `src/settings/vault-settings.ts`, since the schema that gives them is out. A test compares them to the schema, which tests can import.
- A test fails if zod, Next or a second React enters the bundle, or if it grows past 600 KB. The limit was 550 until the drawers and the registers came (0017). It has moved with the pages since, and is 790 (0026). The test builds with the real stylesheet of the pane: until 0.12.0 it built with a single rule, and saw 61 KB less than what is shipped.
- Settings typed by the user have checks of their own, without zod (0006).
- Kasten writes dates with dayjs, which the plugin has to teach Obsidian's language (0005): it names the version Kasten resolves to, and a test fails if two copies enter the bundle.
- A module of Kasten that does something when it is imported, and is imported only for that, would be dropped. None the plugin reaches does.
- `pnpm kasten local` points the plugin at a checkout of Kasten on this machine, `pnpm kasten npm` back at the package. Only a link in `node_modules` moves, so nothing can be committed, and the build prints which Kasten it used. The build always takes React from this repository, so the checkout's own copy never enters the bundle.

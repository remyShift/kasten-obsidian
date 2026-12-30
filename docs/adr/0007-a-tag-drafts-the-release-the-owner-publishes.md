# A tag drafts the release, the owner publishes it

Obsidian reads the latest version in the `manifest.json` of `main`, then downloads `main.js`, `manifest.json` and `styles.css` from the GitHub release whose tag is that version. `.github/workflows/release.yml` makes that release: a tag is refused unless it is on `main` and equal to the manifest's version, without a `v`. CI's checks then run on it, and the files they built are attached one by one to a draft, with a signed attestation of where they were built.

The release stays a draft until the owner has tried its files in a vault: CI opens Obsidian for Linux only (0014), and once the plugin is listed, a published release reaches its users with no other step.

`manifest.json` and `package.json` name the same version, held by a test. `minAppVersion` is the version the end-to-end specs ran in. The settings tab needs 1.13 at least, but nothing before 1.15.1 was tried.

`main.js` and `styles.css` each carry, at their top, the notices and the licence of what they embed, since Obsidian installs nothing beside them. The build reads them from the packages whose code is in the bundle, and stops on a library that is under neither the MIT nor the ISC licence.

The directory reviews each release, and an error keeps it out. That review runs on Obsidian's site, from the owner's account, and has no documented API. So the owner runs it on the branch before merging a new version. Obsidian's own action, `obsidianmd/obsidian-workflows`, holds a part of it: the manifest, the licence, the dependencies, the build and the scanner's lint rules. `.github/workflows/obsidian-checks.yml` runs it when a pull request changes the manifest. What it finds is a warning, only a build that breaks fails it, and it is not required to merge: its rules move with Obsidian, and it lacks checks of the review, such as the one on script elements that failed 0.1.0.

The sources give that review no warning, and CI keeps it so. `pnpm lint` also runs Obsidian's ESLint rules, in `eslint.obsidian.config.mjs`, and allows no warning. The review runs an older version of that plugin, which does not work with ESLint 10 here: two rules of our own cover what only the older one sees. A test does the same for every `.css` file of the repository. The review skips folders by their names: the helpers of the end-to-end specs, which drive Obsidian from outside, are in `e2e/testUtils` for that reason, and what only Tailwind reads is in `scripts` with the rest of the build. That one is a `.pcss`, PostCSS's own extension, since Obsidian's action reads each `.css` wherever it is.

## Considered Options

- **Publishing the release at once:** rejected. A build that does not load would reach users before anyone opened it.
- **Building in the job that releases:** rejected. Installing and building run the code of every dependency, in a job that can write to the repository. The files go from one job to the other instead.
- **Committing the built files:** rejected. Obsidian does not read them there, and they would drift from the sources.
- **A notices file in the release:** rejected. Obsidian downloads three files and no other, so the copies users hold would lack it.
- **Releasing with Obsidian's action too:** rejected. It builds, attests and releases in one job, which can then write to the repository while it runs the dependencies' code.
- **Lowering `minAppVersion` to 1.13:** possible once the specs have run there.

## Consequences

- Between the merge of a new version and the publication of its release, `main` names a version nobody can download: the tag follows the merge closely.
- `versions.json` is not needed yet. The release that raises `minAppVersion` adds it, so an older Obsidian still finds the last version it can run.
- The directory's review builds the plugin itself, with `pnpm build`. The build writes in `dist/`, and holds no path of the machine and nothing that depends on `NODE_ENV`, so two builds of a commit are the same. The review warns when its own differs from the release, as it did for 0.13.0. Its environment is not documented, and `NODE_ENV` is the one difference we could reproduce: the names of React were read in the build it selects (0003). CI builds twice, once with `NODE_ENV=production`, and fails if the files differ.

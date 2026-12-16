# A tag drafts the release, the owner publishes it

Obsidian reads the latest version in the `manifest.json` of `main`, then downloads `main.js`, `manifest.json` and `styles.css` from the GitHub release whose tag is that version. `.github/workflows/release.yml` makes that release: a tag is refused unless it is on `main` and equal to the manifest's version, without a `v`. CI's checks then run on it, and the files they built are attached one by one to a draft, with a signed attestation of where they were built.

The release stays a draft until the owner has tried its files in a vault: CI never opens Obsidian (0001), and once the plugin is listed, a published release reaches its users with no other step.

`manifest.json` and `package.json` name the same version, held by a test. `minAppVersion` is the version the end-to-end specs ran in. The settings tab needs 1.13 at least, but nothing before 1.15.1 was tried.

`main.js` and `styles.css` each carry, at their top, the notices and the licence of what they embed, since Obsidian installs nothing beside them. The build reads them from the packages whose code is in the bundle, and stops on a library that is not under the MIT licence.

## Considered Options

- **Publishing the release at once:** rejected. A build that does not load would reach users before anyone opened it.
- **Building in the job that releases:** rejected. Installing and building run the code of every dependency, in a job that can write to the repository. The files go from one job to the other instead.
- **Committing the built files:** rejected. Obsidian does not read them there, and they would drift from the sources.
- **A notices file in the release:** rejected. Obsidian downloads three files and no other, so the copies users hold would lack it.
- **Lowering `minAppVersion` to 1.13:** possible once the specs have run there.

## Consequences

- Between the merge of a new version and the publication of its release, `main` names a version nobody can download: the tag follows the merge closely.
- `versions.json` is not needed yet. The release that raises `minAppVersion` adds it, so an older Obsidian still finds the last version it can run.
- The directory's review builds the plugin itself, with `pnpm build`. The build writes in `dist/` and holds no path of the machine, so two builds of a commit are the same.

# Kasten for Obsidian

A desktop Obsidian plugin that shows Kasten's desk, drawers, corkboard, projects, archivist, registers and pinned tabs in a tab. It builds from the sources of `@remyshift/kasten`, whose repository holds the domain words (`GLOSSARY.md`: name things with its terms), the design system (`docs/design-system.md`: read it before styling anything) and the ADRs that a comment here calls "Kasten's". `README.md` covers the commands.

## Invariants

Each one has its ADR in `docs/adr/`; read it before touching the area.

- **One folder touches the Obsidian API**: `src/obsidian/`. The rest takes what it needs as arguments and is tested without Obsidian (0001).
- **The plugin writes only on a gesture**, through Obsidian's API, and never over a file. 0010 lists what each gesture writes: a new one is added there.
- **The index is in memory and follows the vault's events.** A note that cannot be read is left out and named on the pane; an update that fails keeps the last index on screen, says so, and a rebuild catches up (0002).
- **Kasten's modules are used as they are**: no copy, no module replaced at build time. When one does not fit, the change is made in Kasten and released: stop and explain it to the owner (0003).
- **The plugin opens no file by itself**: Obsidian's API reads and writes everything, and no text is run as code (0009).
- **Only the archivist sends anything, and only it and git's history start programs**, those the user named by their whole path: once a question is asked (0019), or when a page that counts the days opens or the user comes back to Kasten's tab or to Obsidian (0024). These settings and the archivist's history stay on this computer, never in the vault, and what a model wrote is never drawn by Obsidian (0019).
- **Nothing leaks, either way**: the pane draws in a shadow root, and `styles.css` styles nothing of Obsidian's (0004).

A new architectural decision gets its own ADR, next number, same shape as the existing ones (decision as title, a paragraph, `## Considered Options`, `## Consequences` when there are some).

## Where things live

- `src/obsidian/`: the plugin, its tab, its settings tab, the vault's files, the text of a note and the questions, as Obsidian has them. `src/main.ts` only gives the plugin.
- `src/live-index/`: the index and the date format found in the notes (0020), the vault as it sees it (`vault-notes.ts`), and how a batch of events becomes changes (`change-plan.ts`).
- `src/settings/`: the settings of the vault and of the plugin, the rules they are checked by (by hand: no zod, 0003 and 0006), the settings tab as data (`settings-page.ts`, and `projects-group.ts` for the projects, `archivist-group.ts` for the archivist, `activity-group.ts` for git, `tabs-list.ts` for the tabs, `plugins-group.ts` for the tracking and the timetable, `vault-group.ts` for the vault as a whole), and which notes the index holds.
- `src/vault-access/`: the vault as Kasten's authoring reads and writes it, over the few calls of Obsidian's that `src/obsidian/` gives.
- `src/archivist/`: what the archivist's page asks: its answers over Kasten's, the choices and the history kept on this computer (0019).
- `src/activity/`: the days counted from git's history, once the user names its program (0024).
- `src/daily/`: finding and creating today's daily.
- `src/capture/`: what files a card, a new one or a draft of the archivist's, through Kasten's `captureNote`.
- `src/plugins/`: what Kasten's two official plugins ask, answered for their folder, and its changes told to them (0023). Their own code is in `kasten-plugins`, at the commit `package.json` names.
- `src/projects/`: what the project pages change in the vault.
- `src/pane/`: what the tab draws: its pages (`pages.ts`, the tab's state, 0011), the tabs that lead there (`tabs.ts`, 0021), the commands that do (`page-commands.ts`, 0027), their links, what Kasten's `Desk`, `Drawer` and `Registers` (0017), `PinnedFolder` (0018), `Corkboard` (0015, 0016), `Archivist` (0019) and project pages ask of their host, Tracking and Timetable (`PluginPage.tsx`, 0023), the answers of a model (`AnswerText.tsx`, `answer-blocks.ts`), the panel open in a tab (`tab-panel.ts`) and its note's text, drawn (`note-text.ts`, 0013), ticked and edited (`PanelEditor.tsx`, 0026), the pane's strings in French and English (`messages.ts`), its stylesheet.
- `scripts/`: the build. `bundle.ts` makes `main.js`, `licences.ts` the notices at its top, `stylesheets.ts` and `fonts.ts` make `styles.css`, from `pane-tailwind.pcss`, which holds what only Tailwind reads.
- `patches/`: what pnpm changes in React DOM at install, so the bundle creates no script element (0008).
- `e2e/`: the specs that run in Obsidian, and their vault. Their helpers are in `testUtils/`, a name Obsidian's review skips (0007). `dated-vault.ts` adds what depends on the day: daily notes, and the dates the notes were created on. `container/` is the image they run in (0014). `programs/` stands for `claude` and for a search server. `project-vault.ts` adds the project of `board.spec.ts`, `panel.spec.ts` and `panel-text.spec.ts`, `day-first-project.ts` that of `dates.spec.ts`, `plugin-folders.ts` the two folders of `plugin-pages.spec.ts`.
- `docs/images/`: the README's captures, copied from `.cache-e2e/captures/`, and its video, `demo.webp`, which the directory of plugins shows too, unlike an `.mp4`.

## Clean code

`eslint.config.mjs` holds Kasten's clean code rules (its ADR 0011), without a baseline. `eslint.obsidian.config.mjs` holds those of Obsidian's review, with no warning allowed (0007).

- New code passes every rule. When a rule blocks a change, say so in your answer and leave the call to the owner; an `eslint-disable` carries `-- reason`.
- Split a long function into functions you can each name in one sentence. Name a constant after its meaning, never after its value. Order a file top-down, callers above the functions they call.
- Comment only what the code cannot say: why, a rule from Obsidian the reader would not guess, a pointer to an ADR.
- A mock or stub only stands at a boundary the test cannot cross. `src/testing/fake-vault.ts` stands for Obsidian's vault; a test asserts what the user or caller gets.

## Working

- TDD: the test comes first, next to the file (`*.test.ts(x)`, Vitest).
- Done means `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and `pnpm build` all pass, as in CI, and `pnpm e2e`, which runs the specs in a container: it opens no window and needs Docker started (0014).
- `pnpm e2e:window` and `pnpm measure` open Obsidian on the owner's machine, and it takes their screen: never run one before they say yes, each time. `pnpm e2e --project measure` adds the measure to the specs in the container, a quarter slower.
- Never open the owner's vault or their Obsidian profile from a script.
- A class of Kasten's used in the pane is only compiled if its folder is a `@source` of `scripts/pane-tailwind.pcss`.
- Code, tests, ADRs and docs are in English.
- What the user reads names the pages Home, Folders, Graph, Projects, Assistant and Statistics (`desk`, `drawer`, `corkboard`, `projects`, `archivist`, `registers` in the code, and in the ids of the commands, which never change). A drawer is still a folder chosen in the settings.
- A pull request's body follows `.github/PULL_REQUEST_TEMPLATE.md`. Its Visuals come from `.cache-e2e/captures/`, made on the test vault by `pnpm e2e`, never from a real vault: this repository is public.
- Captures reach the pull request through `gh`'s `--attach`: reference each one in the body as `![what it shows](./wide.png)`, alone in its paragraph, and pass `--attach <path>` once per file.
- Never push a tag unless the owner asks for it: it drafts a release (0007).
- `main` takes pull requests only, squashed, with `checks`, `obsidian` and `claude-review` green. The review runs when the pull request opens; after a push, the `claude-review` label asks for a new pass.

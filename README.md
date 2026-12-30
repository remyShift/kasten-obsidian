# Kasten

Kasten is a new way to explore an Obsidian vault. It adds a tab with a home page, your folders, a graph of links, project boards and timelines, statistics, and an assistant that answers from your notes. Two more pages are optional: Tracking, to follow offers or clients, and Timetable, for your typical week. The pages run inside Obsidian, with no server to run. The assistant searches your notes on its own, and can answer with a local model or with Claude if you set one up.

![Kasten in Obsidian: its tab opens on the home page, then the folders, the graph of links, a task dragged across a project board, a question answered by the assistant, and the statistics](docs/images/demo.webp)

47 seconds on a demo vault, also as [a video you can pause](docs/images/demo.mp4). Claude's answer in it is written in advance.

## Home

![The home page in an Obsidian tab: a question card for the assistant, today's daily, the notes created each month, three orphans to file, the last changed notes and the most cited ones](docs/images/desk.png)

- **Question card:** a question for [the assistant](#assistant), which waits on its page for you to ask it.
- **Daily:** today's daily note, or a button that creates it from your template.
- **To file:** the orphans, notes that no other note links to and that link to none.
- **Loan card:** how many notes were created each month, over a year, from the dates of their files, or from [the history of git](#settings) if you name its program. A copy of a vault, such as a `git clone`, can give every file the day it was made.
- **On the pile:** the last changed notes.
- **Most cited:** the notes with the most backlinks.
- **On this day:** the daily note of six months ago.
- **Shelves:** the notes of the folders you choose, with those past their date flagged.

The home page follows the vault as you write. A click opens a note in the same tab, and Obsidian's Back returns to it; Cmd or Ctrl and a click opens a new tab. It is in French when Obsidian is, in English otherwise, unless you choose its language in the settings, and dark when Obsidian is.

Open it from the ribbon, or with its [command](#commands).

## A new card

![The dialog of a new card in an Obsidian tab, over the home page: a title, a text, and the button that files it](docs/images/new-card.png)

**+ new card**, at the top of every page, or its [command](#commands), takes a title and a text, and makes a note of them in your [captures folder](#settings). The dialog then links to it, and is ready for the next one.

## Folders

![The folders in an Obsidian tab: a tab for each folder of the vault, and the notes of the open one as cards in columns](docs/images/drawer.png)

Each folder at the top of your vault is a drawer, with its colour and its number of notes. **Folders** opens on the whole vault: pick a folder, then its subfolders. A click opens a note, and Back goes up the way you came down.

A folder you go to often can have a tab of its own: pin it in the settings and give it a name. Its tab comes after the others unless you move it, and shows that folder and those under it, nothing above.

![A pinned tab in an Obsidian tab: the folder Knowledge, named What I know, and its notes as cards in columns](docs/images/pinned.png)

## Graph

![The graph in an Obsidian tab: the most cited note pinned in the middle, the notes linked to it as cards around it, red strings between them](docs/images/corkboard.png)

A note is pinned in the middle of a corkboard, and those around it hang from red strings, one for each link. Up to 40 notes are index cards you can read, with the colour of their drawer; more than that are pins, which turn into titles, then cards, as you zoom in.

**Graph**, among the tabs of the pane, opens it on your most cited note. The command **See the note in the graph** opens it on the note you are reading.

- **By links:** the notes one link away, then two, then three.
- **By folders:** the folder of the note, then the one above it.
- **Whole vault:** every note, up to 2,000.

![A folder of 1,200 notes in the graph: pins, and the strings between them](docs/images/corkboard-large.png)

| What you do | What happens |
| --- | --- |
| Click a card | It goes to the middle. Back walks the other way |
| Double-click a card | Its note opens in the tab |
| Cmd or Ctrl and a click, or the middle button | Its graph opens in a new tab |
| Drag the cork, or press an arrow key | The board slides |
| Turn the wheel, pinch, or press `+` or `-` | The board zooms |
| Press `0` | The whole board is back in sight |

The graph follows the vault as you write, and writes nothing in it.

## Projects

![A project's board in an Obsidian tab: its tasks as cards in three columns, To do, In progress and Done](docs/images/board.png)

A project is a folder, and a task is a note in it with a `status` property. There is no database: what you see is in your notes, and stays there without the plugin.

**Projects**, among the tabs of the pane, lists the subfolders of your projects folder, `Projects` or `Projets` unless you choose another. You can create a project there, the first one included.

- **Board:** a column for each status. Drag a card to another column to change its status, or add a task at the foot of a column. **Columns** names, orders and colours them, ten at most.
- **Timeline:** each task as a bar, from its `start` to its `due`, by week or by month. Dates are read in the format your notes use, `15-12-2026` as well as `2026-12-15`. Tasks without a date are listed apart.
- **Sub-tasks:** a task whose `parent` property links to another one of the project. The parent shows how many of them are done.
- **Templates:** a new task starts from the general template, completed by the project's own when it has one.
- **Obsidian view:** a Bases file that shows the same tasks as a board in Obsidian itself.

![The timeline of a project: a bar for each task, from its start to its due date, with its status](docs/images/timeline.png)

### The panel of a task

![A task open in a panel beside the board: its status, its properties, and its text on ruled paper](docs/images/panel.png)

A click on a card or a bar opens the task beside the board; a note of the project opens there too. For a task, you change its status and its properties, add a sub-task, or delete it. Cmd or Ctrl and S saves, and Esc closes the panel.

The text of the note is drawn by Obsidian, formulas, callouts and embedded notes included. Its checkboxes can be ticked there, and **Edit the content** turns it into markdown to edit in place. **Open the card** opens the note itself. A change is refused when the same property, or the text, was changed elsewhere meanwhile: nothing is written, and you can take the new text or copy yours.

![The text of a task edited in the panel, as markdown](docs/images/panel-editor.png)

## Assistant

![The assistant in an Obsidian tab: a question, its answer with a link to a note, the notes it comes from, and the questions asked before](docs/images/archivist.png)

**Assistant** answers a question from your notes. Ask it from the card of the home page, from its tab, or with its [command](#commands). Who answers is up to you:

- **Search only:** the notes that hold the words of your question. This is all there is until you set up something else, and nothing is started or sent.
- **Local model:** a model on your computer, behind a server that speaks OpenAI's API, such as Ollama or llama.cpp.
- **Claude:** Claude Code's `claude` program, on your own subscription. An account is needed, and a paid plan.

An answer links to the notes it cites, and lists those it was given. **Turn it into a card** opens a draft you read over, then file as a note. The last fifty questions stay in the margin, on this computer.

The search can also go by meaning, for all three, if you have an MCP server that searches your vault.

## Statistics

![The statistics in an Obsidian tab: six figures on the vault, then a calendar where each day with new notes is stamped](docs/images/registers.png)

**Statistics** counts what is in the vault: its notes, words and links, the days notes were created, each drawer, the most cited notes, the state of the links, the records and the daily notes. It also lists the notes to write, those a link asks for and that do not exist.

The days come from the dates of the files, as on the loan card of the home page: after a `git clone`, they can all be the same one. In a vault kept with git, name its program in the settings: the statistics then count the notes changed each day, and the loan card those created, from the history.

## Tracking

![The tracking of a folder of job offers: the offers by the day they arrived, each with its status](docs/images/tracking.png)

Job offers, clients, leads: anything that arrives, moves through statuses and needs a follow-up, one note each. Turn it on in the settings and choose its folder, and **Tracking** has a tab. Each note of the folder with a `status` property is there, in three views:

- **By arrival day:** under the day of the first line of its `history`, or of its last change.
- **History:** every change of status, day by day.
- **Follow-ups:** what has stayed too long in a status, once the project note says how long.

Every view narrows by a click on a status, by a search, and by the values of a property which sorts the notes in a few groups.

In the first two views, a click unfolds a day, and a filter unfolds the days it keeps. A click on a note unfolds its properties. Its status changes on the spot, and is dated in its `history`. A status can also have a day of its own, an interview's for instance: with `dates`, a note in that status has a field for it, saved in the property you name. The project note, which has the name of the folder, says the rest, each line optional:

```markdown
---
columns:
  - Found
  - Applied
  - Interview
followUp:
  - "Applied: 7"
dates:
  - "Interview: interview"
colors:
  - "Interview: green"
---
```

## Timetable

![A typical week as an hour grid: slots of the same colour when they have the same text](docs/images/timetable.png)

Your typical week, the same every week, to keep open through the day. Turn it on in the settings and choose its folder, and **Timetable** has a tab, which offers to create its note. It is a plain table, which you can also edit in Obsidian:

```markdown
| Time        | Mon  | Tue    | Wed  | Thu    | Fri           | Sat | Sun |
| ----------- | ---- | ------ | ---- | ------ | ------------- | --- | --- |
| 09:00-12:00 | Work | Work   | Work | Work   | [[Portfolio]] |     |     |
```

Click an empty place to add a slot, or draw it. Drag a slot to move it, or its bottom edge to change its end, and click it to edit it. Slots with the same text share a colour, and a link opens its note. **Undo the last change** takes back one change. When the note changed meanwhile, a change made on the page is not kept, and the page says so.

Both are [Kasten's official plugins](https://github.com/remyShift/kasten-plugins), built into this one. The others of Kasten's marketplace are for its site alone.

## Commands

Every page opens from Obsidian's command palette, where you can also give it a hotkey, even when its tab is hidden.

| Command | In French | What it does |
| --- | --- | --- |
| **Open the home page** | Ouvrir l'accueil | Opens [Home](#home), as the ribbon's icon does |
| **Open the folders** | Ouvrir les dossiers | Opens [Folders](#folders) on the whole vault |
| **Open the graph** | Ouvrir le graphe | Opens [Graph](#graph) on the most cited note |
| **See the note in the graph** | Voir la note dans le graphe | Opens it on the note you are reading. Listed while a note is in front |
| **Open the projects** | Ouvrir les projets | Opens [Projects](#projects) |
| **Ask the assistant** | Demander à l'assistant | Opens [Assistant](#assistant) on a new question |
| **Open the statistics** | Ouvrir les statistiques | Opens [Statistics](#statistics) |
| **Open “…”** | Ouvrir « … » | Opens a pinned tab, by its name: one command for each |
| **Open the tracking** | Ouvrir le suivi | Opens [Tracking](#tracking), once it is on and has a folder |
| **Open the timetable** | Ouvrir l'emploi du temps | Opens [Timetable](#timetable), once it is on and has a folder |
| **Write a new card** | Écrire une nouvelle fiche | Opens the dialog of [a new card](#a-new-card) |
| **Read the whole vault again** | Relire tout le vault | Starts the index afresh |

The palette shows them after `Kasten:`. The command of a pinned tab comes, changes its name and goes with the tab, and keeps its hotkey when you rename it.

## Install

Kasten runs on desktop only, with Obsidian 1.15.1 or later. It has been tried on macOS, and its tests also run on Linux. Windows has not been tried.

In Obsidian, open **Settings → Community plugins → Browse**, look for **Kasten**, then install it and turn it on. Its page in the directory is [community.obsidian.md/plugins/kasten](https://community.obsidian.md/plugins/kasten).

To install it by hand instead, put `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/remyShift/kasten-obsidian/releases/latest) in `.obsidian/plugins/kasten/`, in your vault, then turn **Kasten** on in **Settings → Community plugins**.

**If the plugin does not load**, download [Obsidian's installer](https://obsidian.md/download) and run it again, over the one you have. Kasten needs the SQLite of a recent Electron, the engine Obsidian runs on, and Obsidian updates itself without updating Electron. Your vaults and settings stay as they are.

## Settings

![The settings tab: the language, two drawers with their name and letter, a shelf with its date format, a pinned tab, and the tabs of the header with a switch each](docs/images/settings.png)

- **Language:** Obsidian's when it is French, English otherwise, or the one you choose. It is that of the pane and of the settings, at once; the commands and the ribbon's icon take it the next time Obsidian starts. It changes nothing in your vault, which has a language of its own, below.
- **Drawers:** the folders that sort your notes, each with its name, the letter on its cards and a colour given by its order. With none chosen, each folder at the root of the vault is a drawer.
- **Shelves:** folders whose notes show on the home page. If their names start with a date, give its format to flag those past it.
- **Pinned tabs:** folders with a tab of their own, each with its name.
- **Header tabs:** every tab, to drag into the order you like, with a switch that hides it. The page of a hidden tab still opens from its command, from a link or from Back.
- **Excluded folders:** left out of everything Kasten shows.

![The settings of the vault: its language, the name on the plate, a pattern of excluded notes, the folder and the format of the daily notes, the captures folder and the capture template](docs/images/settings-vault.png)

- **Language of the vault:** Obsidian's, or French or English if you choose one. It names the months in the path of a daily note, and what Kasten names when you do not: the tasks folder, the general template, the columns.
- **Name on the plate:** written at the top of the pane, after KASTEN.
- **Excluded notes:** patterns, one per line, for the notes a folder does not tell apart. `**/_template.md` leaves out every note of that name, `Work/*.draft.md` the drafts of one folder.
- **Folder** and **Format of the daily notes:** Obsidian's when left empty. The format is a path, folders included, such as `YYYY/MMMM/DD-MM-YYYY`. If it is not Obsidian's, Obsidian's own command, or a calendar plugin, does not find the notes created here. With no folder, Kasten only finds the daily notes that sit where the format puts them.
- **Captures folder** and **Capture template:** where a new card goes, or a draft of the assistant you file, and the note it starts from. `{{title}}`, `{{date}}` and `{{time}}` are filled in as Obsidian's templates do, and the text comes after. Left empty, it goes where Obsidian puts new notes, with its text alone. The template is no card itself: Kasten leaves it out.

![The settings of the projects: their folder, the folder of their tasks, the templates, the columns, the two dates of the timeline, and the format of the dates](docs/images/settings-projects.png)

- **Projects folder:** each of its subfolders is a project.
- **Tasks folder:** the folder of each project where its new tasks go, `Tasks` or `Tâches` unless you name another; `/` puts them straight into the project's. Tasks are read wherever they are in the project.
- **Task templates** and **General template:** whether a project's template completes the general one or is left aside, and which note is the general one.
- **Board columns:** those of every project whose note names none of its own. A task in the last one is done.
- **Start** and **End on the timeline:** the two date properties a bar runs between, `start` and `due` unless you name others.
- **Date format:** how your notes write a date in their properties, such as `DD-MM-YYYY`. Left empty, it is deduced from your notes, and shown in grey. `YYYY-MM-DD` is always read too. In the panel of a task, a date you change keeps the format it had, and a new one takes this format. So does the date of a new line in a task's `history`, unless the last one there is in `YYYY-MM-DD` or the format has letters or a space.

![The settings of the tracking and of the timetable: a switch, a folder and the name of a tab for each](docs/images/settings-plugins.png)

- **Tracking** and **Timetable:** a switch for each, off at first. Once on, choose its folder, and the name of its tab if you want another. Turned off or without a folder, there is no tab and nothing is read. For the timetable, also the name of its note, `Timetable` or `Emploi du temps` unless you give another.

![The settings of the activity: the program of git, and what it is used for](docs/images/settings-activity.png)

- **Git's program:** the whole path of `git`, as `which git` gives it in a terminal, for a vault kept in a repository. It stays on this computer, like the settings of the assistant. Left empty, nothing is started. When the history cannot be read, the page says why and counts from the dates of the files.

![The settings of the assistant: who answers, the program and the model of Claude, the address of a local model, and the program that searches by meaning](docs/images/settings-archivist.png)

The settings of the assistant stay on this computer: they are not in your vault, so a sync does not carry them, and nobody can slip in a program for you to run.

- **Who answers:** the choice offered first, and **Instructions** added to each question to a model.
- **Claude's program:** the whole path of `claude`, as `which claude` gives it in a terminal. If it holds the version of Node, look for one that does not, or it stops working at the next update: `~/.local/share/mise/shims/claude` with mise, for instance, written in full. **Claude's model** is `sonnet` unless you name another.
- **Address**, **name** and **options of the local model:** for Ollama, `http://127.0.0.1:11434/v1/chat/completions` and the name of the model. The server has to accept requests from `app://obsidian.md`: Ollama does.
- **Program that searches by meaning:** the whole path of an MCP server, its arguments, and the tool that searches. When it fails, the search goes by words.

The rest comes from Obsidian: the template of the daily notes, and their folder and format unless you chose others (Periodic Notes if you use it, else the core plugin), the templates folder, which is left out too, and the theme.

## What it reads, runs and writes

- **Network:** none, unless you set up the assistant. It then sends your question, your **Instructions**, and the title, the path and an excerpt of up to eight notes, to the address of the local model you typed, or to Anthropic through `claude`, each time you ask, and at no other time. The plugin sends and downloads nothing else, and has no telemetry. An address you click in **Tracking** opens in your browser. What a model answers is drawn without its images, and its code is not run. Obsidian draws the text of a note in the panel as it does when the note is open: an image from the web in that note is loaded when its panel opens, and another plugin that draws in notes does so there too.
- **Notes:** read through Obsidian, and indexed in memory only. The index is gone when Obsidian closes.
- **Other files:** only their names, so that the statistics do not take a linked image for a note to write.
- **Obsidian's settings:** read through Obsidian too, in your vault's configuration folder (`.obsidian`, or the name you gave it), never written: `app.json`, `core-plugins.json`, `daily-notes.json`, `templates.json`, and the `data.json` of Periodic Notes and of Dataview.
- **Programs:** none, unless you name some. **Git**, if you named its program, is asked for the last commit when the home page or the statistics open and, with a tab of Kasten open, each time you come back to that tab or to Obsidian, and for the history when that commit is new. It only reads (`git rev-parse` and `git log`), and starts nothing that the repository's own settings name. The **assistant** starts the two you named, and only when you ask a question: `claude`, for one answer, and the server that searches by meaning, which is given the question, and stays until its settings change or the plugin stops. What each does with it is its own: `claude` follows your Claude Code settings, and keeps its sessions in its own folder, `~/.claude`, with the question and the excerpts.
- **On this computer, outside the vault:** the settings of the assistant and its last fifty answers, and the path of git's program, in Obsidian's own storage. Turning the plugin off leaves them there.
- **Other files outside the vault:** none. The plugin opens no file by itself: Obsidian reads and writes them all.
- **Clipboard:** used only when you cut, copy or paste yourself, or click **Copy my text**, which the panel offers when the note you were editing was changed elsewhere meanwhile.
- **Writing:** only on a click or a key of yours, listed below, and the plugin's own settings, in its `data.json`.

| What you do | What is written |
| --- | --- |
| Press **Today's daily** | Today's daily note, if there is none yet |
| **Create the project** | Its folder, with an empty note of the same name and its Bases file. The projects folder too, in a vault without one |
| Drop a card in another column | The `status` of its note, and a dated line in its `history` |
| **+ task**, then **Add** | The task's note, filled from the templates. The tasks folder too, in a project without one |
| **Save**, or Cmd or Ctrl and S, in the panel of a task | The properties you changed, a dated line in `history` when the status is one of them, and the text if you edited it |
| Tick a checkbox of the text, in that panel | The mark between its brackets |
| **+ sub-task**, in the panel of a task | The sub-task's note, filled from the templates, with its `parent` |
| **Delete the task**, in its panel | Its note is deleted, after Obsidian's own question, unless you told Obsidian not to ask. It goes where Obsidian's **Deleted files** setting sends it: the system's trash, the vault's, or nowhere. A task that still has sub-tasks is not deleted |
| **Columns**, then **Save** | `columns` and `colors` in the project's note, created if there is none |
| **Create the Obsidian view** | The project's Bases file |
| **Create a template for this project** | The template's note, and a link to it in the project's note |
| **Create** the general template | Its note, in the projects folder |
| Choose a status in **Tracking** | The `status` of its note, and a dated line in its `history` |
| **Create the timetable** | Its note, with an empty table, in the folder you chose |
| Add, change, drag, delete or undo a slot of **Timetable** | The rows of the table it touches |
| **File it**, in the dialog of a new card or under a draft of the assistant | A note with that title and that text, from the capture template if you chose one, in the captures folder or where Obsidian puts new notes |

Creating never writes over a file that is there. Changing a property, or ticking a box, touches only its lines, and leaves the rest as you wrote it.

## Working on it

With Node 26 or later and pnpm:

```sh
pnpm install
pnpm build         # main.js, styles.css and manifest.json, in dist/
pnpm lint && pnpm format:check && pnpm typecheck && pnpm test
```

To try it, copy `dist/` to `.obsidian/plugins/kasten/` in a test vault, then turn the plugin on in Obsidian's settings.

```sh
pnpm e2e           # the built plugin, in Obsidian for Linux, in a container
pnpm e2e:window    # the same, in the Obsidian of this machine
pnpm measure       # how long the index holds Obsidian's thread, on 1,400 generated notes
```

`pnpm e2e` opens no window. It needs Docker, and what follows it goes to Playwright (`pnpm e2e panel.spec.ts`). The first run downloads Obsidian from its own releases. GitHub runs the same on each pull request, which cannot merge without it.

The two others open an Obsidian window, which comes to the front: for less than a minute, or over two for `measure`. They use a throwaway profile and a copy of a test vault. Your own Obsidian, its settings and your vaults are not touched. They look for Obsidian in macOS's `/Applications`, or where `OBSIDIAN_PATH` says. Captures land in `.cache-e2e/captures/`.

The pages and the index are the own code of [Kasten](https://github.com/remyShift/kasten), the site this plugin comes from, from the `@remyshift/kasten` version `package.json` names. To build from a Kasten on your machine instead:

```sh
pnpm kasten local            # ../kasten, or the folder you name after it
pnpm kasten npm              # back to the published one
```

This only moves a link in `node_modules`: there is nothing to undo before a commit.

The decisions are in [docs/adr](docs/adr).

### Releasing

1. In a pull request, set the new version in `manifest.json` and `package.json`. The Obsidian checks workflow then runs the part of the directory's review that Obsidian publishes.
2. Before merging, run the whole review on the branch: **Review branch**, on the plugin's page at [community.obsidian.md](https://community.obsidian.md). An error there keeps the version out of the directory.
3. Once it is merged, tag that commit of `main` with the version alone, and push the tag: `git tag 0.1.0 && git push origin 0.1.0`.
4. The Release workflow checks, builds and drafts the GitHub release. Try its three files in a vault, then publish it.

`gh attestation verify main.js --repo remyShift/kasten-obsidian` says whether a file was built by that workflow.

## Licence

[MIT](LICENSE). The libraries built into `main.js` (React, js-yaml, picomatch, Day.js, Tailwind CSS, the markdown language of CodeMirror and those they need) are under the MIT licence too, but for d3-force and the three it needs (d3-dispatch, d3-quadtree, d3-timer), which lay out the graph and are under the ISC licence. The typefaces in `styles.css` (Courier Prime, Space Grotesk, Source Serif 4, Caveat) are under the SIL Open Font License. Each file starts with the notices and the licence of what it holds.

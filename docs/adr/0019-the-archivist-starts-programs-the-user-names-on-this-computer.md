# The archivist starts programs the user names, on this computer

The plugin draws Kasten's archivist (its ADR 0047) as a page, with the question card on the desk. It answers in the ways the site does: with the notes it finds, with a model behind an address, or with `claude -p` on the user's own subscription. The search can go by meaning, through a server that speaks MCP (Kasten's ADR 0046). Two of these start a program, which 0009 ruled out: that rule now has this one exception, and its rule on files stands. `main.js` asks Node for `child_process` too, from two of Kasten's modules, and a test names them.

Nothing starts and nothing is sent until the user has filled a setting in and asked a question. With no setting, the archivist looks for the words of the question in the index. A question typed on the desk is written in the form of the page and waits there: only a click or Enter on that page asks it, so the state of a tab, which a synced layout may bring, asks nothing. `claude` stops with the question. The search server stays open for the next one, until its settings change. All of it stops with the plugin.

**The settings of the archivist stay on this computer.** They go to the storage Obsidian keeps for a vault in its own profile (`App.saveLocalStorage`), and not to `data.json`: that file is in the vault, which a sync, a repository or a colleague can write, and it would then choose a program to run here, or an address to send notes to. The history of the last fifty answers stays there too: it quotes the notes, and is no note itself. Obsidian shares one small storage between its vaults, so the oldest answers leave first when it is full.

A program is named by its whole path. An app opened from the Dock does not have the terminal's `PATH`, and a bare name would let whatever is found first run. `claude` runs in the folder it is in, since the plugin makes none outside the vault: it reads the instructions it finds where it runs, and whoever can write there can already replace the program. It gets no tool, no MCP server and no API key, as on the site.

What a model writes is drawn by `AnswerText`, which makes elements of the markdown models write, and never by Obsidian, unlike the text of a note (0013). Obsidian hands each block of code to the plugin that asked for its language: a note could have the model write a `dataviewjs` block, which would then run. An image is only its text, since its address could carry a note out. A link out of the vault is followed by a click alone.

The page is `{ page: 'archivist' }`, with the question to write in the form or the number of an answer (0011). A question being asked is kept in the tab without going to another page, and then its answer in its place, so that Back, a restart and a duplicated tab find the answer once there is one. "File it" creates the note in the captures folder of the settings, else where Obsidian puts new ones, from the capture template when there is one (0010).

## Considered Options

- **The settings in `data.json`, with the others:** rejected, for the reason above. Asking again on each computer whether to trust them would leave the same question to a dialog, which one learns to dismiss.
- **Search alone, which starts nothing:** rejected by the owner, who wants the plugin to do what the site does.
- **Anthropic's API with a key:** rejected. The owner pays for a subscription, and the plugin would hold a secret.
- **Asking the site to answer:** rejected. The plugin runs without a server.
- **Obsidian's `requestUrl` for the local model, which no server can refuse:** rejected. It gives the answer in one piece once it is written.
- **Obsidian's drawing of the answer, with the dangerous parts taken out first:** rejected. The list of languages other plugins run is theirs, and changes.

## Consequences

- The page of the plugin in Obsidian's directory can say it runs programs and uses the network. The README says which, and when.
- A new computer starts with nothing set up.
- A local model has to let in the pages of `app://obsidian.md`. Ollama does; another server may need a setting.
- The answer kept in a note is drawn by Obsidian like any other note, with its code and its images. The draft is there to be read over first.
- An answer is drawn without what models seldom write: footnotes, formulas and callouts stay text.
- `main.js` may weigh 650 KB, 50 more than before.

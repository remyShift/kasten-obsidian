# Obsidian draws the text of a note, in Kasten's style

> Since 0026, the checkboxes of the note can be ticked and its text edited in the panel. How it is drawn stands.

The panel of a task or of a project's note shows its text. On the site, Kasten turns the markdown into HTML with a library. Here `MarkdownRenderer` does it, Obsidian's own: what the user sees is what Obsidian understands of the note, embedded notes, callouts, formulas and footnotes included.

It is drawn in the pane's shadow root (0004), where Obsidian's style does not reach. Kasten's `note-prose` applies to it, on the ruled paper of the site, and `src/pane/note-text.css` adds what only Obsidian writes. The owner chose this look on captures, next to Obsidian's own.

What is drawn is only read, but for the checkboxes of the note (0026). `forReading` (`src/pane/note-text.ts`) makes it so, once when it is drawn and again each time Obsidian adds to it, as it does late for an embedded note:

- A link inside the vault takes the address of the pane's own links, so it opens its note the same way, and asks first about changes not saved. One whose note is missing loses its address and looks it: a click cannot create the note. It is looked up from the note it is written in, which can be an embedded one.
- A link out of the vault is left as it is. Obsidian's window opens it in the browser.
- A tag and a footnote lead nowhere. Obsidian's public API has nothing to open its search.
- A box of an embedded note cannot be ticked, since it would change on screen and not in its note.
- A button does not send the form the text is in.

A formula needs rules that Obsidian keeps in its own document, in `#MJX-CHTML-styles`, and adds to as it meets new signs. They are copied beside the text once it is drawn, and again when Obsidian adds to it. Until then the formulas are hidden: without their rules, a fraction reads as two numbers. Obsidian makes both wait about a tenth of a second, and the rest of the text does not.

## Considered Options

- **Kasten's own renderer, as on the site:** rejected. It weighs more than what is left in `main.js`, resolves links through the site's routes, and would read some notes otherwise than Obsidian, beside Obsidian.
- **The text in Obsidian's document, shown through a `<slot>`:** works, and Obsidian's style then applies, code colours and formulas included. Rejected by the owner, who preferred the look of the site.
- **Editing the text in the panel:** rejected. Obsidian's editor is a click away, and its public API has none to put elsewhere.

## Consequences

- `#MJX-CHTML-styles` is not in the public API. If an update renames it, fractions read wrong without an error: `e2e/panel.spec.ts` looks at one.
- What other plugins draw in a note, such as a Dataview query, runs here as it does when the note is open, and has no style of its own.
- An image of the web in a note is loaded when its panel opens, as Obsidian does when it opens the note.
- Code has no colours, and the lines of the paper run behind tables, as on the site.
- A link to a heading opens its note at the top.

# The corkboard is a page whose state is its centre

The tab gains a page, the corkboard, between the desk and the projects. It draws Kasten's `Corkboard` from Kasten's `corkboardView` (its ADR 0042), over the index in memory. It writes nothing.

Its place is the note in the middle, the mode and the reach, all three in the tab's state (0011). So Back walks from card to card, each new centre being a page, and a tab opens again on the board it was left on. The zoom and the part in sight are not in it: a board opens whole, as on the site.

The tab named "The corkboard" leads to no note in particular. The most cited one is looked for at the click, and it is its path that enters the state: which note is cited most can change, and Back has to find the board that was there. The state holds no note only when there was none to find, in a vault without a link or not read yet.

"See the note on the corkboard" centres it on the note in front. It is offered only while a note is in front, not when Obsidian merely remembers the last one, and only for a note of the index: the settings can leave some out.

A card is a plain link like the others, but a click on it waits: a second one within half a second opens the note, where the first alone centres it. The board holds back the click it waits on, and `followLinks` leaves alone any click already held back.

The board is as tall as what the pane has left under the header, or 320 pixels in a low one. What it needs around it is written in pixels in `CorkboardPage.tsx`, once for a wide pane and once for a narrow one, where what steers the board is above it.

The view is worked out at each update of the index while the page is in sight, like the desk (0002). When it equals the last one the pane keeps that one, and nothing is drawn again. Laying the cards out is most of that work, up to 0.4 s for a whole vault, and depends only on the notes and the links between them: the last eight layouts are kept, for all the tabs, and a note changed elsewhere finds the one in sight again.

d3-force lays the cards out. It and the three libraries it brings are under the ISC licence, where all the others were under MIT: `scripts/licences.ts` carries both texts, and still stops the build at any other.

## Considered Options

- **The most cited note looked for by the page, with a state that names none:** rejected. Back would come to another board than the one left, as soon as another note is cited more.
- **A command that opens the corkboard without a note:** not added. The tab is one click away once Kasten is open, and what is wanted from a note is that note.
- **The zoom in the state too:** rejected. Every turn of the wheel would be a page to go back through, or a state that Obsidian is never told of.
- **A pane that follows the note being read:** rejected by the owner. In a sidebar some 300 pixels wide, the cards become pins.

## Consequences

- A note renamed or deleted is not followed by the tabs centred on it, nor by their history: the page says the note is gone, and leads to the most cited one.
- A change in the height of Kasten's header or of what steers the board has to be brought to the two heights in `CorkboardPage.tsx`. A spec fails when the page scrolls.

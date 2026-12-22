# A large board is laid out in pieces, while the last one stays

The corkboard shows up to 2,000 notes, as on Kasten's site. Laying out 1,400 takes some 0.4 s, on the only thread Obsidian has. Up to 40 notes, a board is laid out at once. Past that, Kasten's `layoutInSteps` (its ADR 0043) is asked for steps during 8 ms, then Obsidian has the thread back before the next piece: it paints, and answers keys and clicks.

What was on screen stays there meanwhile. When another place is asked for, a message over it says how many cards are being pinned. When it is the board in sight that changes, because a link was written, nothing is said: the new board takes its place, and the zoom and the part in sight are kept.

A layout is dropped when the tab goes to another place, closes, or is hidden, and when what it lays out is no longer what the board holds. A change elsewhere in the vault does not start it over.

The last eight layouts are kept, for all the tabs. One is found again by its notes, their distances and their links, compared one by one: first in the order they are asked for, which costs less than 0.1 ms on 1,400 notes, then sorted, since a new centre asks for the same notes in another order.

Kasten measures the board with the observer of the window it was first drawn in. Obsidian says when it moves the tab to another window, and the page is then drawn anew.

## Considered Options

- **A worker:** rejected. Its code would be a second bundle, started from a text, which the plugin does not do (0009), and Kasten's ADR 0043 gives steps short enough to do without.
- **`requestIdleCallback`:** rejected. Obsidian is seldom idle while someone types, and the board would wait for as long.
- **An empty page with the message:** rejected. Walking through a large folder would blink at each note.
- **A digest of the notes and links, as the site's cache:** rejected. It needs `node:crypto`, one more module than the plugin takes (0009).
- **A large board updated only when the tab comes back in sight:** kept in reserve, had a note modified held the thread for more than 14 ms. It holds it for 16 in the container, a quarter slower than the machine the 14 are for: some 13 are expected there, and are still to be measured.

## Consequences

- A link that changes on a board of 1,400 notes keeps the thread busy for some 170 ms, in pieces of 36 ms at most.
- A board that keeps changing faster than it is laid out stays on its last state until the changes pause.

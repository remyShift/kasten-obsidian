import { canonical, type Board, type BoardInput } from '@/features/corkboard/layout';

/** As many as Kasten's site keeps. */
const BOARDS_KEPT = 8;

interface KeptBoard {
  asked: BoardInput;
  /** In an order that does not depend on the centre: a recentre asks for the same notes in another one. */
  inOrder: BoardInput;
  board: Board;
}

/**
 * The last boards laid out, found again by their notes and links. Kasten's site compares a digest of them, which needs
 * a module of Node's that the plugin does not take (docs/adr/0009).
 */
export class BoardCache {
  /** The most recently asked for first. */
  #kept: KeptBoard[] = [];

  find(asked: BoardInput): Board | undefined {
    // Most changes of a vault leave a board as it was, and ask for it in the same order: no need to sort it.
    const found = this.#kept.find((kept) => isSameInput(kept.asked, asked)) ?? this.#findInOrder(asked);
    if (!found) return undefined;
    this.#putFirst({ ...found, asked });
    return found.board;
  }

  keep(asked: BoardInput, board: Board): void {
    this.#putFirst({ asked, inOrder: canonical(asked), board });
  }

  #findInOrder(asked: BoardInput): KeptBoard | undefined {
    const candidates = this.#kept.filter(({ asked: { nodes, links } }) => {
      return nodes.length === asked.nodes.length && links.length === asked.links.length;
    });
    if (candidates.length === 0) return undefined;
    const inOrder = canonical(asked);
    return candidates.find((kept) => isSameInput(kept.inOrder, inOrder));
  }

  #putFirst(kept: KeptBoard): void {
    const others = this.#kept.filter(({ board }) => board !== kept.board);
    this.#kept = [kept, ...others].slice(0, BOARDS_KEPT);
  }
}

export function isSameInput(one: BoardInput, other: BoardInput): boolean {
  return (
    one.nodes.length === other.nodes.length &&
    one.links.length === other.links.length &&
    one.nodes.every(({ id, distance }, at) => id === other.nodes[at]?.id && distance === other.nodes[at].distance) &&
    one.links.every(({ source, target }, at) => {
      return source === other.links[at]?.source && target === other.links[at].target;
    })
  );
}

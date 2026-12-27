import { canonical, type Board, type BoardInput } from '@/features/corkboard/layout';

const BOARDS_KEPT = 8;

interface KeptBoard {
  asked: BoardInput;
  inOrder: BoardInput;
  board: Board;
}

export class BoardCache {
  #kept: KeptBoard[] = [];

  find(asked: BoardInput): Board | undefined {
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

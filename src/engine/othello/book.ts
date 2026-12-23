import {
  applyOthelloMove,
  createInitialOthelloBoard,
  getPlayerMasks,
  parseOthelloSquare,
} from './bitboard';
import {
  canonicalizePosition,
  INV_SYM_MAP,
  SYM_MAP,
} from './geometry';
import { OthelloBitboard, OthelloColor } from './types';

export { canonicalizePosition };

/**
 * Curated grandmaster Othello opening lines (canonicalized across all 8 symmetries).
 * Covers Perpendicular (Tiger, Rose-Bill, Heath, Leader's Tiger, Rose, Iwasaki),
 * Diagonal (Cow, Buffalo, Tanida, Maruoka, Chimney), and Parallel refutations.
 * Used strictly on Standard 8x8 (64-playable-square) boards.
 */
const BOOK_LINES: string[][] = [
  // Perpendicular -> Tiger / Leader's Tiger / Rose-Bill / Heath
  ['F5', 'D6', 'C3', 'D3', 'C4', 'F4', 'F6', 'E6'],
  ['F5', 'D6', 'C3', 'D3', 'C4', 'F4', 'C5', 'B3'],
  ['F5', 'D6', 'C3', 'D3', 'C4', 'F4', 'E3', 'C5'],
  ['F5', 'D6', 'C3', 'D3', 'C4', 'B4', 'C5', 'D2'],
  ['F5', 'D6', 'C3', 'D3', 'C4', 'F6', 'F4', 'E3'],
  // Perpendicular -> Rose / Rose-v-Toth / Aubrey
  ['F5', 'D6', 'C4', 'D3', 'C3', 'F4', 'E3', 'C5'],
  ['F5', 'D6', 'C4', 'D3', 'E6', 'F4', 'C5', 'C6'],
  ['F5', 'D6', 'C5', 'F4', 'E3', 'C6', 'D3', 'F6'],
  ['F5', 'D6', 'C6', 'F4', 'C3', 'D3', 'E3', 'C4'],
  // Diagonal -> Cow / Buffalo / Tanida / Maruoka / Chimney
  ['F5', 'F6', 'E6', 'F4', 'E3', 'D2', 'D3', 'C5'],
  ['F5', 'F6', 'E6', 'F4', 'C3', 'D6', 'C5', 'B5'],
  ['F5', 'F6', 'E6', 'D6', 'C5', 'F4', 'E3', 'C6'],
  ['F5', 'F6', 'D3', 'C5', 'E6', 'F4', 'D6', 'C6'],
  ['F5', 'F6', 'C4', 'D3', 'E6', 'F4', 'C5', 'C6'],
  // Parallel -> strong Black response
  ['F5', 'F4', 'E3', 'D6', 'C5', 'F6', 'E6', 'D3'],
  ['F5', 'F4', 'C3', 'D3', 'C4', 'D6', 'C5', 'E3'],
];

// Canonical position key -> recommended canonical move square
const BOOK_TABLE = new Map<string, number>();

function buildOpeningBook(): void {
  for (const line of BOOK_LINES) {
    let board: OthelloBitboard = createInitialOthelloBoard();
    let turn: OthelloColor = 'black';

    for (let ply = 0; ply < line.length; ply++) {
      const sq = parseOthelloSquare(line[ply]);
      if (sq === null || sq < 0) break;

      const { pLo, pHi, oLo, oHi } = getPlayerMasks(board, turn);
      const { key, sym } = canonicalizePosition(pLo, pHi, oLo, oHi);
      const canonicalMove = SYM_MAP[sym][sq];

      if (!BOOK_TABLE.has(key)) {
        BOOK_TABLE.set(key, canonicalMove);
      }

      const applied = applyOthelloMove(board, turn, sq);
      if (!applied || applied.gameOver) break;
      board = applied.board;
      turn = applied.nextTurn;
    }
  }
}

buildOpeningBook();

/**
 * Looks up a canonical opening book move for the given position (relative to side-to-move).
 * Returns the square index in the caller's original orientation, or null if out of book.
 */
export function lookupOpeningBook(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number
): number | null {
  const { key, sym } = canonicalizePosition(pLo, pHi, oLo, oHi);
  const canonicalMove = BOOK_TABLE.get(key);
  if (canonicalMove === undefined) return null;
  return INV_SYM_MAP[sym][canonicalMove];
}

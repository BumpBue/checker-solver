import {
  applyOthelloMove,
  createInitialOthelloBoard,
  ctz32,
  getPlayerMasks,
  parseOthelloSquare,
} from './bitboard';
import { OthelloBitboard, OthelloColor } from './types';

// 8 dihedral symmetries of an 8x8 board
// sym 0..3: rotations 0, 90, 180, 270
// sym 4..7: horizontal flip + rotations 0, 90, 180, 270
const SYM_MAP: Uint8Array[] = [];
const INV_SYM_MAP: Uint8Array[] = [];

for (let sym = 0; sym < 8; sym++) {
  const fwd = new Uint8Array(64);
  const inv = new Uint8Array(64);
  for (let sq = 0; sq < 64; sq++) {
    let r = sq >> 3;
    let c = sq & 7;
    if (sym >= 4) c = 7 - c;
    const rot = sym & 3;
    for (let k = 0; k < rot; k++) {
      const nr = c;
      const nc = 7 - r;
      r = nr;
      c = nc;
    }
    const dst = (r << 3) | c;
    fwd[sq] = dst;
    inv[dst] = sq;
  }
  SYM_MAP.push(fwd);
  INV_SYM_MAP.push(inv);
}

function transformMasks(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  sym: number
): [number, number, number, number] {
  const map = SYM_MAP[sym];
  let npLo = 0;
  let npHi = 0;
  let noLo = 0;
  let noHi = 0;

  let m = pLo | 0;
  while (m !== 0) {
    const dst = map[ctz32(m)];
    if (dst < 32) npLo |= 1 << dst;
    else npHi |= 1 << (dst - 32);
    m &= m - 1;
  }
  m = pHi | 0;
  while (m !== 0) {
    const dst = map[32 + ctz32(m)];
    if (dst < 32) npLo |= 1 << dst;
    else npHi |= 1 << (dst - 32);
    m &= m - 1;
  }
  m = oLo | 0;
  while (m !== 0) {
    const dst = map[ctz32(m)];
    if (dst < 32) noLo |= 1 << dst;
    else noHi |= 1 << (dst - 32);
    m &= m - 1;
  }
  m = oHi | 0;
  while (m !== 0) {
    const dst = map[32 + ctz32(m)];
    if (dst < 32) noLo |= 1 << dst;
    else noHi |= 1 << (dst - 32);
    m &= m - 1;
  }

  return [npLo >>> 0, npHi >>> 0, noLo >>> 0, noHi >>> 0];
}

export function canonicalizePosition(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number
): { key: string; sym: number } {
  let bestKey = '';
  let bestSym = 0;

  for (let sym = 0; sym < 8; sym++) {
    const [tpLo, tpHi, toLo, toHi] = transformMasks(pLo, pHi, oLo, oHi, sym);
    const key = `${tpLo.toString(36)},${tpHi.toString(36)},${toLo.toString(36)},${toHi.toString(36)}`;
    if (sym === 0 || key < bestKey) {
      bestKey = key;
      bestSym = sym;
    }
  }
  return { key: bestKey, sym: bestSym };
}

/**
 * Curated grandmaster Othello opening lines (canonicalized across all 8 symmetries).
 * Covers Perpendicular (Tiger, Rose-Bill, Heath, Leader's Tiger, Rose, Iwasaki),
 * Diagonal (Cow, Buffalo, Tanida, Maruoka, Chimney), and Parallel refutations.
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

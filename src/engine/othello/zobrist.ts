import { ctz32 } from './bitboard';

// Deterministic 64-bit Zobrist tables stored as paired 32-bit unsigned ints (lo, hi)
// Index 0..63 = player disc at sq, 64..127 = opponent disc at sq (side-to-move relative!)
// Because Negamax search always passes (pLo, pHi, oLo, oHi) relative to side-to-move,
// hashing (p, o) directly makes the hash side-to-move invariant without needing a turn key!

export const ZOBRIST_P_LO = new Uint32Array(64);
export const ZOBRIST_P_HI = new Uint32Array(64);
export const ZOBRIST_O_LO = new Uint32Array(64);
export const ZOBRIST_O_HI = new Uint32Array(64);

let seed = 0x9e3779b9;
function nextRand32(): number {
  let x = seed | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  seed = x;
  return x >>> 0;
}

for (let i = 0; i < 64; i++) {
  ZOBRIST_P_LO[i] = nextRand32();
  ZOBRIST_P_HI[i] = nextRand32();
  ZOBRIST_O_LO[i] = nextRand32();
  ZOBRIST_O_HI[i] = nextRand32();
}

export interface Hash64 {
  lo: number;
  hi: number;
}

/**
 * Computes a 64-bit Zobrist hash (lo, hi) relative to side-to-move (p = current player, o = opponent).
 */
export function computePositionHash(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  out: Hash64
): void {
  let hLo = 0;
  let hHi = 0;

  let m = pLo | 0;
  while (m !== 0) {
    const sq = ctz32(m);
    hLo ^= ZOBRIST_P_LO[sq];
    hHi ^= ZOBRIST_P_HI[sq];
    m &= m - 1;
  }
  m = pHi | 0;
  while (m !== 0) {
    const sq = 32 + ctz32(m);
    hLo ^= ZOBRIST_P_LO[sq];
    hHi ^= ZOBRIST_P_HI[sq];
    m &= m - 1;
  }
  m = oLo | 0;
  while (m !== 0) {
    const sq = ctz32(m);
    hLo ^= ZOBRIST_O_LO[sq];
    hHi ^= ZOBRIST_O_HI[sq];
    m &= m - 1;
  }
  m = oHi | 0;
  while (m !== 0) {
    const sq = 32 + ctz32(m);
    hLo ^= ZOBRIST_O_LO[sq];
    hHi ^= ZOBRIST_O_HI[sq];
    m &= m - 1;
  }

  out.lo = hLo >>> 0;
  out.hi = hHi >>> 0;
}

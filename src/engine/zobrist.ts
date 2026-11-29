import { RuleConfig } from './types';

// Deterministic PRNG (SplitMix64) so Zobrist keys are identical across Worker and Server
function splitmix64(seed: bigint): () => bigint {
  let state = seed;
  return () => {
    state = (state + 0x9e3779b97f4a7c15n) & 0xffffffffffffffffn;
    let z = state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & 0xffffffffffffffffn;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & 0xffffffffffffffffn;
    return (z ^ (z >> 31n)) & 0xffffffffffffffffn;
  };
}

const MAX_SQUARES = 100; // supports 8x8 (64) and 10x10 (100)
const PIECE_TYPES = 4; // -2, -1, 1, 2 mapped to 0, 1, 2, 3

const pieceKeys = new BigUint64Array(MAX_SQUARES * PIECE_TYPES);
let turnKey = 0n;

function pieceToIndex(piece: number): number {
  switch (piece) {
    case -2:
      return 0;
    case -1:
      return 1;
    case 1:
      return 2;
    case 2:
      return 3;
    default:
      return -1;
  }
}

(() => {
  const next = splitmix64(0x517cc1b727220a95n);
  for (let i = 0; i < pieceKeys.length; i++) {
    pieceKeys[i] = next();
  }
  turnKey = next();
})();

export function computeZobristHash(
  board: Int8Array,
  turn: 'red' | 'black',
  rule: RuleConfig
): bigint {
  let hash = BigInt(
    (rule.boardSize << 8) |
      (rule.forcedCapture ? 1 : 0) |
      (rule.maxCapture ? 2 : 0) |
      (rule.flyingKing ? 4 : 0) |
      (rule.kingMustLandDirectlyBehind ? 8 : 0) |
      (rule.orthogonal ? 16 : 0)
  );
  for (let sq = 0; sq < board.length; sq++) {
    const p = board[sq];
    if (p !== 0) {
      const idx = pieceToIndex(p);
      if (idx >= 0) {
        hash ^= pieceKeys[sq * PIECE_TYPES + idx];
      }
    }
  }
  if (turn === 'black') {
    hash ^= turnKey;
  }
  return hash;
}

export function getPieceZobristKey(sq: number, piece: number): bigint {
  const idx = pieceToIndex(piece);
  if (idx < 0) return 0n;
  return pieceKeys[sq * PIECE_TYPES + idx];
}

export function getTurnZobristKey(): bigint {
  return turnKey;
}

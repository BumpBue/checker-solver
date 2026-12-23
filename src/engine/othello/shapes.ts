import {
  createEmptyOthelloBoard,
  parseOthelloSquare,
  popcount64,
  setSquarePiece,
} from './bitboard';
import { FULL_MASK_32, OthelloBitboard, OthelloShapeId } from './types';

export interface OthelloShapePreset {
  id: Exclude<OthelloShapeId, 'custom'>;
  playableLo: number;
  playableHi: number;
  playableCount: number;
  initialBlack: string[];
  initialWhite: string[];
}

function buildMaskFromPredicate(
  pred: (r: number, c: number) => boolean
): { lo: number; hi: number; count: number } {
  let lo = 0;
  let hi = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (pred(r, c)) {
        const sq = r * 8 + c;
        if (sq < 32) lo |= 1 << sq;
        else hi |= 1 << (sq - 32);
      }
    }
  }
  const uLo = lo >>> 0;
  const uHi = hi >>> 0;
  return { lo: uLo, hi: uHi, count: popcount64(uLo, uHi) };
}

// 1. Standard 8x8 (64 playable squares)
const STANDARD_MASK = {
  lo: FULL_MASK_32,
  hi: FULL_MASK_32,
  count: 64,
};

// 2. Cross 48: 8x8 minus the four 2x2 corner blocks (A1,B1,A2,B2 / G1,H1,G2,H2 / A7,B7,A8,B8 / G7,H7,G8,H8)
const CROSS_MASK = buildMaskFromPredicate((r, c) => {
  const inCornerRow = r <= 1 || r >= 6;
  const inCornerCol = c <= 1 || c >= 6;
  return !(inCornerRow && inCornerCol);
});

// 3. Octagon 52: 8x8 minus the four 3-square corner triangles (A1,B1,A2 / G1,H1,H2 / A7,A8,B8 / H7,G8,H8)
const OCTAGON_MASK = buildMaskFromPredicate((r, c) => {
  if (r + c <= 1) return false;
  if (r + (7 - c) <= 1) return false;
  if (7 - r + c <= 1) return false;
  if (7 - r + (7 - c) <= 1) return false;
  return true;
});

// 4. Mini 6x6: Inner 6x6 (B2..G7, 36 playable squares)
const MINI6_MASK = buildMaskFromPredicate(
  (r, c) => r >= 1 && r <= 6 && c >= 1 && c <= 6
);

// 5. Donut / Center Void 60: 8x8 minus the 4 center squares (D4, E4, D5, E5)
const DONUT_MASK = buildMaskFromPredicate(
  (r, c) => !(r >= 3 && r <= 4 && c >= 3 && c <= 4)
);

export const OTHELLO_SHAPE_ORDER: Exclude<OthelloShapeId, 'custom'>[] = [
  'standard',
  'cross',
  'octagon',
  'mini6',
  'donut',
];

export const OTHELLO_SHAPE_PRESETS: Record<
  Exclude<OthelloShapeId, 'custom'>,
  OthelloShapePreset
> = {
  standard: {
    id: 'standard',
    playableLo: STANDARD_MASK.lo,
    playableHi: STANDARD_MASK.hi,
    playableCount: STANDARD_MASK.count,
    initialBlack: ['E4', 'D5'],
    initialWhite: ['D4', 'E5'],
  },
  cross: {
    id: 'cross',
    playableLo: CROSS_MASK.lo,
    playableHi: CROSS_MASK.hi,
    playableCount: CROSS_MASK.count,
    initialBlack: ['E4', 'D5'],
    initialWhite: ['D4', 'E5'],
  },
  octagon: {
    id: 'octagon',
    playableLo: OCTAGON_MASK.lo,
    playableHi: OCTAGON_MASK.hi,
    playableCount: OCTAGON_MASK.count,
    initialBlack: ['E4', 'D5'],
    initialWhite: ['D4', 'E5'],
  },
  mini6: {
    id: 'mini6',
    playableLo: MINI6_MASK.lo,
    playableHi: MINI6_MASK.hi,
    playableCount: MINI6_MASK.count,
    initialBlack: ['E4', 'D5'],
    initialWhite: ['D4', 'E5'],
  },
  donut: {
    id: 'donut',
    playableLo: DONUT_MASK.lo,
    playableHi: DONUT_MASK.hi,
    playableCount: DONUT_MASK.count,
    // 4-fold symmetric ring framing the 2x2 center void (4 Black, 4 White; 8 legal Black opening moves)
    initialBlack: ['E3', 'F5', 'D6', 'C4'],
    initialWhite: ['D3', 'F4', 'E6', 'C5'],
  },
};

export function createOthelloShapeBoard(
  shapeId: Exclude<OthelloShapeId, 'custom'>,
  mirroredStart = false
): OthelloBitboard {
  const preset = OTHELLO_SHAPE_PRESETS[shapeId];
  let bb = createEmptyOthelloBoard(preset.playableLo, preset.playableHi);
  const blackSquares = mirroredStart ? preset.initialWhite : preset.initialBlack;
  const whiteSquares = mirroredStart ? preset.initialBlack : preset.initialWhite;
  for (const sqStr of blackSquares) {
    const sq = parseOthelloSquare(sqStr);
    if (sq !== null && sq >= 0) {
      bb = setSquarePiece(bb, sq, 1);
    }
  }
  for (const sqStr of whiteSquares) {
    const sq = parseOthelloSquare(sqStr);
    if (sq !== null && sq >= 0) {
      bb = setSquarePiece(bb, sq, -1);
    }
  }
  return bb;
}

export function detectOthelloShapeId(
  playableLo: number,
  playableHi: number
): OthelloShapeId {
  const uLo = playableLo >>> 0;
  const uHi = playableHi >>> 0;
  for (const id of OTHELLO_SHAPE_ORDER) {
    const p = OTHELLO_SHAPE_PRESETS[id];
    if (p.playableLo === uLo && p.playableHi === uHi) {
      return id;
    }
  }
  return 'custom';
}

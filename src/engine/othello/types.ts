export type OthelloColor = 'black' | 'white';

export type OthelloPreset = 'fast' | 'balanced' | 'deepest';

export type OthelloShapeId =
  | 'standard'
  | 'cross'
  | 'octagon'
  | 'mini6'
  | 'donut'
  | 'custom';

export const FULL_MASK_32 = 0xffffffff >>> 0;

export interface OthelloPresetConfig {
  id: OthelloPreset;
  midgameDepth: number;
  exactEndgameEmpty: number;
  maxTimeMs: number;
}

export const OTHELLO_PRESETS: Record<OthelloPreset, OthelloPresetConfig> = {
  fast: {
    id: 'fast',
    midgameDepth: 8,
    exactEndgameEmpty: 10,
    maxTimeMs: 600,
  },
  balanced: {
    id: 'balanced',
    midgameDepth: 11,
    exactEndgameEmpty: 12,
    maxTimeMs: 2000,
  },
  deepest: {
    id: 'deepest',
    midgameDepth: 14,
    exactEndgameEmpty: 15,
    maxTimeMs: 5000,
  },
};

export interface OthelloBitboard {
  blackLo: number;
  blackHi: number;
  whiteLo: number;
  whiteHi: number;
  /**
   * 64-bit playable square mask split into unsigned 32-bit halves (lo: sq 0..31, hi: sq 32..63).
   * Defaults to 0xFFFFFFFF / 0xFFFFFFFF (standard 64-square 8x8 board) when omitted.
   */
  playableLo?: number;
  playableHi?: number;
}

export interface OthelloMoveScore {
  square: number;
  /**
   * Relative to side-to-move:
   * - When isExact is true: exact disc differential (myDiscs - oppDiscs) in [-64, +64].
   * - When isExact is false: heuristic centi-disc score (e.g. +340 displays as +3.4).
   */
  score: number;
  isExact: boolean;
  isBest: boolean;
  pv: number[];
}

export interface OthelloSearchResult {
  jobId?: number;
  depth: number;
  nodes: number;
  nps: number;
  elapsedMs: number;
  isExact: boolean;
  bestMove: number | null;
  evalScore: number;
  pv: number[];
  moveScores: OthelloMoveScore[];
  isBook?: boolean;
}

export interface OthelloSearchOptions {
  preset?: OthelloPreset;
  maxDepth?: number;
  exactEndgameEmpty?: number;
  maxTimeMs?: number;
  jobId?: number;
  shouldStop?: () => boolean;
  onProgress?: (result: OthelloSearchResult) => void;
}

export function oppositeOthelloColor(color: OthelloColor): OthelloColor {
  return color === 'black' ? 'white' : 'black';
}

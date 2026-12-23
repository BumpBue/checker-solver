export type Piece = 0 | 1 | 2 | -1 | -2;
export type Color = 'red' | 'black';

export interface RuleConfig {
  id: string;
  name: string;
  nameTh: string;
  boardSize: 8 | 10;
  orthogonal: boolean;
  startingRows: 2 | 3 | 4;
  forcedCapture: boolean;
  maxCapture: boolean;
  maxCaptureKingPriority?: boolean;
  flyingKing: boolean;
  kingFlyingFirstCapture?: boolean;
  kingFlyingChainCapture?: boolean;
  kingMustLandDirectlyBehind: boolean;
  menCaptureBackward: boolean;
  menMoveSideways?: boolean;
  menCanCaptureKings: boolean;
  midJumpPromotion: boolean;
  removeCapturedDuringJump: boolean;
  firstMoveColor: Color;
}

export interface Move {
  from: number;
  to: number;
  path: number[];
  captures: number[];
  promotes: boolean;
}

export interface CandidateMove {
  move: Move;
  score: number;
  pv: Move[];
  notation: string;
}

export interface SearchResult {
  depth: number;
  score: number;
  bestMove: Move | null;
  topMoves: CandidateMove[];
  pv: Move[];
  nodes: number;
  nps: number;
  timeMs: number;
  mateIn?: number;
}

export interface SearchOptions {
  maxDepth?: number;
  maxTimeMs?: number;
  onProgress?: (progress: SearchResult) => void;
  shouldStop?: () => boolean;
}

export const RED_MAN: Piece = 1;
export const RED_KING: Piece = 2;
export const BLACK_MAN: Piece = -1;
export const BLACK_KING: Piece = -2;
export const EMPTY: Piece = 0;

export function colorToSign(color: Color): 1 | -1 {
  return color === 'red' ? 1 : -1;
}

export function oppositeColor(color: Color): Color {
  return color === 'red' ? 'black' : 'red';
}

export function isKing(piece: number): boolean {
  return piece === 2 || piece === -2;
}

export function pieceColor(piece: number): Color | null {
  if (piece > 0) return 'red';
  if (piece < 0) return 'black';
  return null;
}

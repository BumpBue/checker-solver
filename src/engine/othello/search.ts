import {
  computeFlipMask,
  computeLegalMovesMask,
  CORNER_HI,
  CORNER_LO,
  ctz32,
  getDiscCounts,
  getPlayerMasks,
  Mask64,
  maskToSquares,
  popcount64,
} from './bitboard';
import { canonicalizePosition, lookupOpeningBook } from './book';
import { evaluateOthello } from './eval';
import {
  OTHELLO_PRESETS,
  OthelloBitboard,
  OthelloColor,
  OthelloMoveScore,
  OthelloSearchOptions,
  OthelloSearchResult,
} from './types';
import { computePositionHash, Hash64 } from './zobrist';

const INF = 30000;
const EXACT_INF = 100;

// Transposition Table (262,144 entries = ~4.5 MB, zero GC)
const TT_BITS = 18;
const TT_SIZE = 1 << TT_BITS;
const TT_MASK = TT_SIZE - 1;

const TT_FLAG_NONE = 0;
const TT_FLAG_EXACT = 1;
const TT_FLAG_LOWER = 2;
const TT_FLAG_UPPER = 3;

const ttKeyLo = new Uint32Array(TT_SIZE);
const ttKeyHi = new Uint32Array(TT_SIZE);
const ttScore = new Int16Array(TT_SIZE);
const ttDepth = new Uint8Array(TT_SIZE);
const ttFlag = new Uint8Array(TT_SIZE);
const ttMove = new Int8Array(TT_SIZE);

// Static move ordering table (corners first, edges, center, C/X squares last)
const STATIC_SQUARE_PRIORITY = new Int8Array([
  100, -25, 20, 15, 15, 20, -25, 100,
  -25, -45,  2,  4,  4,  2, -45, -25,
   20,   2, 12,  8,  8, 12,   2,  20,
   15,   4,  8,  6,  6,  8,   4,  15,
   15,   4,  8,  6,  6,  8,   4,  15,
   20,   2, 12,  8,  8, 12,   2,  20,
  -25, -45,  2,  4,  4,  2, -45, -25,
  100, -25, 20, 15, 15, 20, -25, 100,
]);

// Reusable scratch buffers per ply (max depth 64)
const MAX_PLY = 66;
const plyMask: Mask64[] = Array.from({ length: MAX_PLY }, () => ({ lo: 0, hi: 0 }));
const plyFlip: Mask64[] = Array.from({ length: MAX_PLY }, () => ({ lo: 0, hi: 0 }));
const plyOppMask: Mask64[] = Array.from({ length: MAX_PLY }, () => ({ lo: 0, hi: 0 }));
const plyMoves: Int8Array[] = Array.from({ length: MAX_PLY }, () => new Int8Array(36));
const plyScores: Int16Array[] = Array.from({ length: MAX_PLY }, () => new Int16Array(36));
const killer1 = new Int8Array(MAX_PLY);
const killer2 = new Int8Array(MAX_PLY);
const hashScratch: Hash64 = { lo: 0, hi: 0 };

function clearTranspositionTable(): void {
  ttFlag.fill(TT_FLAG_NONE);
}

interface SearchContext {
  nodes: number;
  startTime: number;
  deadline: number;
  aborted: boolean;
  shouldStop?: () => boolean;
}

function checkAbort(ctx: SearchContext): boolean {
  if (ctx.aborted) return true;
  if ((ctx.nodes & 2047) === 0) {
    if (ctx.shouldStop && ctx.shouldStop()) {
      ctx.aborted = true;
      return true;
    }
    if (Date.now() >= ctx.deadline) {
      ctx.aborted = true;
      return true;
    }
  }
  return false;
}

function extractMoveList(lo: number, hi: number, out: Int8Array): number {
  let count = 0;
  let l = lo | 0;
  while (l !== 0) {
    out[count++] = ctz32(l);
    l &= l - 1;
  }
  let h = hi | 0;
  while (h !== 0) {
    out[count++] = 32 + ctz32(h);
    h &= h - 1;
  }
  return count;
}

function sortMoves(moves: Int8Array, scores: Int16Array, count: number): void {
  for (let i = 1; i < count; i++) {
    const m = moves[i];
    const s = scores[i];
    let j = i - 1;
    while (j >= 0 && scores[j] < s) {
      moves[j + 1] = moves[j];
      scores[j + 1] = scores[j];
      j--;
    }
    moves[j + 1] = m;
    scores[j + 1] = s;
  }
}

/**
 * Dynamic priority score for midgame move ordering (respects corner occupancy).
 */
function scoreMidgameMove(
  sq: number,
  ttBest: number,
  ply: number,
  occLo: number,
  occHi: number
): number {
  if (sq === ttBest) return 10000;
  let base = STATIC_SQUARE_PRIORITY[sq];
  // If adjacent corner is already occupied, remove X/C penalty
  if (base < 0) {
    if ((sq === 1 || sq === 8 || sq === 9) && (occLo & 1) !== 0) base = 18;
    else if ((sq === 6 || sq === 14 || sq === 15) && (occLo & (1 << 7)) !== 0) base = 18;
    else if ((sq === 48 || sq === 49 || sq === 57) && (occHi & (1 << 24)) !== 0) base = 18;
    else if ((sq === 54 || sq === 55 || sq === 62) && (occHi & (1 << 31)) !== 0) base = 18;
  }
  if (sq === killer1[ply]) base += 60;
  else if (sq === killer2[ply]) base += 40;
  return base;
}

/**
 * Midgame Negamax PVS with 64-bit Zobrist Transposition Table.
 */
function negamaxMidgame(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  depth: number,
  alpha: number,
  beta: number,
  emptyCount: number,
  ply: number,
  passedPrev: boolean,
  ctx: SearchContext
): number {
  ctx.nodes++;
  if (checkAbort(ctx)) return 0;

  if (emptyCount === 0) {
    return (popcount64(pLo, pHi) - popcount64(oLo, oHi)) * 100;
  }

  if (depth <= 0) {
    return evaluateOthello(pLo, pHi, oLo, oHi, emptyCount);
  }

  // TT Probe
  computePositionHash(pLo, pHi, oLo, oHi, hashScratch);
  const hLo = hashScratch.lo;
  const hHi = hashScratch.hi;
  const ttIdx = hLo & TT_MASK;
  let ttBest = -1;

  if (
    ttFlag[ttIdx] !== TT_FLAG_NONE &&
    ttKeyLo[ttIdx] === hLo &&
    ttKeyHi[ttIdx] === hHi
  ) {
    ttBest = ttMove[ttIdx];
    const entryDepth = ttDepth[ttIdx];
    if (entryDepth < 100 && entryDepth >= depth) {
      const flag = ttFlag[ttIdx];
      const val = ttScore[ttIdx];
      if (flag === TT_FLAG_EXACT) return val;
      if (flag === TT_FLAG_LOWER && val > alpha) alpha = val;
      else if (flag === TT_FLAG_UPPER && val < beta) beta = val;
      if (alpha >= beta) return val;
    }
  }

  const mask = plyMask[ply];
  computeLegalMovesMask(pLo, pHi, oLo, oHi, mask);

  if ((mask.lo | mask.hi) === 0) {
    if (passedPrev) {
      return (popcount64(pLo, pHi) - popcount64(oLo, oHi)) * 100;
    }
    return -negamaxMidgame(
      oLo,
      oHi,
      pLo,
      pHi,
      depth,
      -beta,
      -alpha,
      emptyCount,
      ply + 1,
      true,
      ctx
    );
  }

  const moves = plyMoves[ply];
  const scores = plyScores[ply];
  const moveCount = extractMoveList(mask.lo, mask.hi, moves);

  const occLo = pLo | oLo;
  const occHi = pHi | oHi;
  for (let i = 0; i < moveCount; i++) {
    scores[i] = scoreMidgameMove(moves[i], ttBest, ply, occLo, occHi);
  }
  sortMoves(moves, scores, moveCount);

  const origAlpha = alpha;
  let bestScore = -INF;
  let bestMove = moves[0];
  const flip = plyFlip[ply];

  for (let i = 0; i < moveCount; i++) {
    const sq = moves[i];
    computeFlipMask(pLo, pHi, oLo, oHi, sq, flip);

    const mLo = sq < 32 ? 1 << sq : 0;
    const mHi = sq >= 32 ? 1 << (sq - 32) : 0;
    const nextPLo = (pLo | mLo | flip.lo) >>> 0;
    const nextPHi = (pHi | mHi | flip.hi) >>> 0;
    const nextOLo = (oLo & ~flip.lo) >>> 0;
    const nextOHi = (oHi & ~flip.hi) >>> 0;

    let score: number;
    if (i === 0) {
      score = -negamaxMidgame(
        nextOLo,
        nextOHi,
        nextPLo,
        nextPHi,
        depth - 1,
        -beta,
        -alpha,
        emptyCount - 1,
        ply + 1,
        false,
        ctx
      );
    } else {
      // PVS null-window search
      score = -negamaxMidgame(
        nextOLo,
        nextOHi,
        nextPLo,
        nextPHi,
        depth - 1,
        -alpha - 1,
        -alpha,
        emptyCount - 1,
        ply + 1,
        false,
        ctx
      );
      if (score > alpha && score < beta && !ctx.aborted) {
        score = -negamaxMidgame(
          nextOLo,
          nextOHi,
          nextPLo,
          nextPHi,
          depth - 1,
          -beta,
          -alpha,
          emptyCount - 1,
          ply + 1,
          false,
          ctx
        );
      }
    }

    if (ctx.aborted) return 0;

    if (score > bestScore) {
      bestScore = score;
      bestMove = sq;
      if (score > alpha) {
        alpha = score;
        if (alpha >= beta) {
          if (sq !== killer1[ply]) {
            killer2[ply] = killer1[ply];
            killer1[ply] = sq;
          }
          break;
        }
      }
    }
  }

  // Store in TT
  ttKeyLo[ttIdx] = hLo;
  ttKeyHi[ttIdx] = hHi;
  ttScore[ttIdx] = bestScore;
  ttDepth[ttIdx] = depth;
  ttMove[ttIdx] = bestMove;
  ttFlag[ttIdx] =
    bestScore <= origAlpha
      ? TT_FLAG_UPPER
      : bestScore >= beta
      ? TT_FLAG_LOWER
      : TT_FLAG_EXACT;

  return bestScore;
}

/**
 * Ultra-fast 1-empty-square exact leaf evaluation (zero recursion).
 */
function evalLastEmptyExact(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  emptySq: number,
  ply: number
): number {
  const flip = plyFlip[ply];
  computeFlipMask(pLo, pHi, oLo, oHi, emptySq, flip);
  let pFlips = popcount64(flip.lo, flip.hi);
  const pCount = popcount64(pLo, pHi);
  const oCount = popcount64(oLo, oHi);

  if (pFlips > 0) {
    return pCount - oCount + 1 + 2 * pFlips;
  }

  // Player cannot move; try opponent
  computeFlipMask(oLo, oHi, pLo, pHi, emptySq, flip);
  pFlips = popcount64(flip.lo, flip.hi);
  if (pFlips > 0) {
    return pCount - oCount - 1 - 2 * pFlips;
  }

  return pCount - oCount;
}

/**
 * Exact Endgame Solver returning exact disc differential (myDiscs - oppDiscs).
 * Uses TT + Fastest-First (minimum opponent mobility) + corner ordering + 1-empty fast leaf.
 */
function negamaxExact(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  alpha: number,
  beta: number,
  emptyCount: number,
  ply: number,
  passedPrev: boolean,
  ctx: SearchContext
): number {
  ctx.nodes++;
  if (checkAbort(ctx)) return 0;

  if (emptyCount === 0) {
    return popcount64(pLo, pHi) - popcount64(oLo, oHi);
  }

  if (emptyCount === 1) {
    const eLo = ~(pLo | oLo);
    const eHi = ~(pHi | oHi);
    const sq = eLo !== 0 ? ctz32(eLo) : 32 + ctz32(eHi);
    return evalLastEmptyExact(pLo, pHi, oLo, oHi, sq, ply);
  }

  // TT Probe for exact search (stored with depth = 100 + emptyCount)
  let hLo = 0;
  let hHi = 0;
  let ttIdx = 0;
  let ttBest = -1;
  const useTT = emptyCount >= 4;

  if (useTT) {
    computePositionHash(pLo, pHi, oLo, oHi, hashScratch);
    hLo = hashScratch.lo;
    hHi = hashScratch.hi;
    ttIdx = hLo & TT_MASK;

    if (
      ttFlag[ttIdx] !== TT_FLAG_NONE &&
      ttKeyLo[ttIdx] === hLo &&
      ttKeyHi[ttIdx] === hHi &&
      ttDepth[ttIdx] === 100 + emptyCount
    ) {
      ttBest = ttMove[ttIdx];
      const flag = ttFlag[ttIdx];
      const val = ttScore[ttIdx];
      if (flag === TT_FLAG_EXACT) return val;
      if (flag === TT_FLAG_LOWER && val > alpha) alpha = val;
      else if (flag === TT_FLAG_UPPER && val < beta) beta = val;
      if (alpha >= beta) return val;
    }
  }

  const mask = plyMask[ply];
  computeLegalMovesMask(pLo, pHi, oLo, oHi, mask);

  if ((mask.lo | mask.hi) === 0) {
    if (passedPrev) {
      return popcount64(pLo, pHi) - popcount64(oLo, oHi);
    }
    return -negamaxExact(
      oLo,
      oHi,
      pLo,
      pHi,
      -beta,
      -alpha,
      emptyCount,
      ply + 1,
      true,
      ctx
    );
  }

  const moves = plyMoves[ply];
  const scores = plyScores[ply];
  const moveCount = extractMoveList(mask.lo, mask.hi, moves);
  const flip = plyFlip[ply];

  // Move ordering:
  // - For emptyCount >= 6: Fastest-First (minimum opponent mobility) + TT + corners
  // - For emptyCount 2..5: lightweight TT + corner priority
  if (moveCount > 1) {
    if (emptyCount >= 6) {
      const oppMask = plyOppMask[ply];
      for (let i = 0; i < moveCount; i++) {
        const sq = moves[i];
        if (sq === ttBest) {
          scores[i] = 10000;
          continue;
        }
        computeFlipMask(pLo, pHi, oLo, oHi, sq, flip);
        const mLo = sq < 32 ? 1 << sq : 0;
        const mHi = sq >= 32 ? 1 << (sq - 32) : 0;
        const nPLo = (pLo | mLo | flip.lo) >>> 0;
        const nPHi = (pHi | mHi | flip.hi) >>> 0;
        const nOLo = (oLo & ~flip.lo) >>> 0;
        const nOHi = (oHi & ~flip.hi) >>> 0;
        computeLegalMovesMask(nOLo, nOHi, nPLo, nPHi, oppMask);
        const oppMob = popcount64(oppMask.lo, oppMask.hi);
        const isCorner =
          sq < 32
            ? (CORNER_LO & mLo) !== 0
            : (CORNER_HI & mHi) !== 0;
        // Fewer opponent moves = dramatically smaller subtree
        scores[i] = (32 - oppMob) * 32 + (isCorner ? 120 : 0) + STATIC_SQUARE_PRIORITY[sq];
      }
      sortMoves(moves, scores, moveCount);
    } else {
      for (let i = 0; i < moveCount; i++) {
        const sq = moves[i];
        scores[i] = sq === ttBest ? 10000 : STATIC_SQUARE_PRIORITY[sq];
      }
      sortMoves(moves, scores, moveCount);
    }
  }

  const origAlpha = alpha;
  let bestScore = -EXACT_INF;
  let bestMove = moves[0];

  for (let i = 0; i < moveCount; i++) {
    const sq = moves[i];
    computeFlipMask(pLo, pHi, oLo, oHi, sq, flip);

    const mLo = sq < 32 ? 1 << sq : 0;
    const mHi = sq >= 32 ? 1 << (sq - 32) : 0;
    const nextPLo = (pLo | mLo | flip.lo) >>> 0;
    const nextPHi = (pHi | mHi | flip.hi) >>> 0;
    const nextOLo = (oLo & ~flip.lo) >>> 0;
    const nextOHi = (oHi & ~flip.hi) >>> 0;

    let score: number;
    if (i === 0) {
      score = -negamaxExact(
        nextOLo,
        nextOHi,
        nextPLo,
        nextPHi,
        -beta,
        -alpha,
        emptyCount - 1,
        ply + 1,
        false,
        ctx
      );
    } else {
      score = -negamaxExact(
        nextOLo,
        nextOHi,
        nextPLo,
        nextPHi,
        -alpha - 1,
        -alpha,
        emptyCount - 1,
        ply + 1,
        false,
        ctx
      );
      if (score > alpha && score < beta && !ctx.aborted) {
        score = -negamaxExact(
          nextOLo,
          nextOHi,
          nextPLo,
          nextPHi,
          -beta,
          -alpha,
          emptyCount - 1,
          ply + 1,
          false,
          ctx
        );
      }
    }

    if (ctx.aborted) return 0;

    if (score > bestScore) {
      bestScore = score;
      bestMove = sq;
      if (score > alpha) {
        alpha = score;
        if (alpha >= beta) break;
      }
    }
  }

  if (useTT) {
    ttKeyLo[ttIdx] = hLo;
    ttKeyHi[ttIdx] = hHi;
    ttScore[ttIdx] = bestScore;
    ttDepth[ttIdx] = 100 + emptyCount;
    ttMove[ttIdx] = bestMove;
    ttFlag[ttIdx] =
      bestScore <= origAlpha
        ? TT_FLAG_UPPER
        : bestScore >= beta
        ? TT_FLAG_LOWER
        : TT_FLAG_EXACT;
  }

  return bestScore;
}

/**
 * Reconstructs a Principal Variation starting from `firstMove` by following TT best moves.
 */
function extractPvFromTT(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  firstMove: number,
  maxLen: number
): number[] {
  const pv: number[] = [firstMove];
  const flip: Mask64 = { lo: 0, hi: 0 };
  const mask: Mask64 = { lo: 0, hi: 0 };
  const seen = new Set<string>();

  computeFlipMask(pLo, pHi, oLo, oHi, firstMove, flip);
  const mLo = firstMove < 32 ? 1 << firstMove : 0;
  const mHi = firstMove >= 32 ? 1 << (firstMove - 32) : 0;

  let curPLo = (oLo & ~flip.lo) >>> 0;
  let curPHi = (oHi & ~flip.hi) >>> 0;
  let curOLo = (pLo | mLo | flip.lo) >>> 0;
  let curOHi = (pHi | mHi | flip.hi) >>> 0;

  for (let step = 1; step < maxLen; step++) {
    computeLegalMovesMask(curPLo, curPHi, curOLo, curOHi, mask);
    if ((mask.lo | mask.hi) === 0) {
      // Check if opponent can move (PASS)
      computeLegalMovesMask(curOLo, curOHi, curPLo, curPHi, mask);
      if ((mask.lo | mask.hi) === 0) break;
      const tmpLo = curPLo;
      const tmpHi = curPHi;
      curPLo = curOLo;
      curPHi = curOHi;
      curOLo = tmpLo;
      curOHi = tmpHi;
      continue;
    }

    computePositionHash(curPLo, curPHi, curOLo, curOHi, hashScratch);
    const keyStr = `${hashScratch.lo}:${hashScratch.hi}`;
    if (seen.has(keyStr)) break;
    seen.add(keyStr);

    const ttIdx = hashScratch.lo & TT_MASK;
    if (
      ttFlag[ttIdx] === TT_FLAG_NONE ||
      ttKeyLo[ttIdx] !== hashScratch.lo ||
      ttKeyHi[ttIdx] !== hashScratch.hi
    ) {
      break;
    }

    const sq = ttMove[ttIdx];
    if (sq < 0 || sq > 63) break;
    const sqBit = sq < 32 ? (mask.lo & (1 << sq)) : (mask.hi & (1 << (sq - 32)));
    if (sqBit === 0) break;

    pv.push(sq);

    computeFlipMask(curPLo, curPHi, curOLo, curOHi, sq, flip);
    const sLo = sq < 32 ? 1 << sq : 0;
    const sHi = sq >= 32 ? 1 << (sq - 32) : 0;
    const nextOLo = (curPLo | sLo | flip.lo) >>> 0;
    const nextOHi = (curPHi | sHi | flip.hi) >>> 0;
    const nextPLo = (curOLo & ~flip.lo) >>> 0;
    const nextPHi = (curOHi & ~flip.hi) >>> 0;
    curPLo = nextPLo;
    curPHi = nextPHi;
    curOLo = nextOLo;
    curOHi = nextOHi;
  }

  return pv;
}

function buildResultSnapshot(
  moveScores: OthelloMoveScore[],
  depth: number,
  isExact: boolean,
  ctx: SearchContext,
  jobId?: number,
  isBook?: boolean,
  preferredTieSquare?: number | null
): OthelloSearchResult {
  const sorted = [...moveScores].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (preferredTieSquare !== null && preferredTieSquare !== undefined) {
      if (a.square === preferredTieSquare) return -1;
      if (b.square === preferredTieSquare) return 1;
    }
    return a.square - b.square;
  });
  const bestScore = sorted.length > 0 ? sorted[0].score : 0;
  const bestMove = sorted.length > 0 ? sorted[0].square : null;
  const bestPv = sorted.length > 0 ? sorted[0].pv : [];

  const marked = sorted.map((ms, idx) => ({
    ...ms,
    isBest: idx === 0,
  }));

  const elapsedMs = Math.max(1, Date.now() - ctx.startTime);
  const nps = Math.round((ctx.nodes * 1000) / elapsedMs);

  return {
    jobId,
    depth,
    nodes: ctx.nodes,
    nps,
    elapsedMs,
    isExact,
    bestMove,
    evalScore: bestScore,
    pv: bestPv,
    moveScores: marked,
    isBook,
  };
}

/**
 * Main 3-Phase Othello Solver (Opening Book + Iterative Deepening Midgame PVS + Exact Endgame Solver).
 * Always evaluates EVERY legal root move so the UI can display a complete Pro Heatmap.
 */
export function searchOthello(
  board: OthelloBitboard,
  turn: OthelloColor,
  options: OthelloSearchOptions = {}
): OthelloSearchResult {
  const presetCfg = OTHELLO_PRESETS[options.preset ?? 'balanced'];
  const targetDepth = options.maxDepth ?? presetCfg.midgameDepth;
  const exactThreshold = options.exactEndgameEmpty ?? presetCfg.exactEndgameEmpty;
  const maxTimeMs = options.maxTimeMs ?? presetCfg.maxTimeMs;

  const { pLo, pHi, oLo, oHi } = getPlayerMasks(board, turn);
  const { empty: emptyCount } = getDiscCounts(board);

  const startTime = Date.now();
  const ctx: SearchContext = {
    nodes: 0,
    startTime,
    deadline: startTime + maxTimeMs,
    aborted: false,
    shouldStop: options.shouldStop,
  };

  const rootMask: Mask64 = { lo: 0, hi: 0 };
  computeLegalMovesMask(pLo, pHi, oLo, oHi, rootMask);
  const legalSquares = maskToSquares(rootMask.lo, rootMask.hi);

  if (legalSquares.length === 0) {
    const pCount = popcount64(pLo, pHi);
    const oCount = popcount64(oLo, oHi);
    return {
      jobId: options.jobId,
      depth: 0,
      nodes: 1,
      nps: 1000,
      elapsedMs: 1,
      isExact: true,
      bestMove: null,
      evalScore: pCount - oCount,
      pv: [],
      moveScores: [],
    };
  }

  clearTranspositionTable();
  killer1.fill(-1);
  killer2.fill(-1);

  const flip: Mask64 = { lo: 0, hi: 0 };
  const bookMove = emptyCount >= 46 ? lookupOpeningBook(pLo, pHi, oLo, oHi) : null;
  const hasValidBookMove = bookMove !== null && legalSquares.includes(bookMove);

  // Precompute child bitboards and deduplicate dihedral-symmetric root moves
  // so mathematically identical moves (e.g. D3/C4/F5/E6 on move 1) always receive the exact same score!
  interface RootEquivalenceGroup {
    sq: number;
    allSquares: number[];
    nextPLo: number;
    nextPHi: number;
    nextOLo: number;
    nextOHi: number;
    lastScore: number;
  }

  const groupMap = new Map<string, RootEquivalenceGroup>();
  const rootChildren: RootEquivalenceGroup[] = [];

  for (const sq of legalSquares) {
    computeFlipMask(pLo, pHi, oLo, oHi, sq, flip);
    const mLo = sq < 32 ? 1 << sq : 0;
    const mHi = sq >= 32 ? 1 << (sq - 32) : 0;
    const nextPLo = (pLo | mLo | flip.lo) >>> 0;
    const nextPHi = (pHi | mHi | flip.hi) >>> 0;
    const nextOLo = (oLo & ~flip.lo) >>> 0;
    const nextOHi = (oHi & ~flip.hi) >>> 0;

    // Canonicalize child position (opponent to move: o = nextO, p = nextP)
    const { key } = canonicalizePosition(nextOLo, nextOHi, nextPLo, nextPHi);
    const existing = groupMap.get(key);
    if (existing) {
      existing.allSquares.push(sq);
      // Prefer the book move as the representative of its symmetry class
      if (sq === bookMove) {
        existing.sq = sq;
        existing.nextPLo = nextPLo;
        existing.nextPHi = nextPHi;
        existing.nextOLo = nextOLo;
        existing.nextOHi = nextOHi;
        existing.lastScore = 9000;
      }
    } else {
      const grp: RootEquivalenceGroup = {
        sq,
        allSquares: [sq],
        nextPLo,
        nextPHi,
        nextOLo,
        nextOHi,
        lastScore: sq === bookMove ? 9000 : STATIC_SQUARE_PRIORITY[sq],
      };
      groupMap.set(key, grp);
      rootChildren.push(grp);
    }
  }

  // Helper to expand equivalence group scores to all legal root squares identically
  const expandGroupScores = (
    groupEntries: Array<{
      group: RootEquivalenceGroup;
      score: number;
      isExact: boolean;
      pv: number[];
    }>
  ): OthelloMoveScore[] => {
    const expanded: OthelloMoveScore[] = [];
    for (const entry of groupEntries) {
      for (const sq of entry.group.allSquares) {
        expanded.push({
          square: sq,
          score: entry.score,
          isExact: entry.isExact,
          isBest: false,
          pv: sq === entry.group.sq ? entry.pv : [sq],
        });
      }
    }
    return expanded;
  };

  // Initial static ordering (book move first, then corners, etc.)
  rootChildren.sort((a, b) => b.lastScore - a.lastScore);

  let latestResult: OthelloSearchResult | null = null;
  const preferredTieSq = hasValidBookMove ? bookMove : null;

  // Phase 3: Exact Endgame Solver when emptyCount <= exactThreshold
  if (emptyCount <= exactThreshold) {
    // Emit a fast midgame preview first when emptyCount >= 10 so heatmap appears immediately
    if (emptyCount >= 10 && options.onProgress) {
      const previewGroups: Array<{
        group: RootEquivalenceGroup;
        score: number;
        isExact: boolean;
        pv: number[];
      }> = [];
      for (const child of rootChildren) {
        const sc = -negamaxMidgame(
          child.nextOLo,
          child.nextOHi,
          child.nextPLo,
          child.nextPHi,
          Math.min(4, emptyCount - 1),
          -INF,
          INF,
          emptyCount - 1,
          1,
          false,
          ctx
        ) | 0;
        if (ctx.aborted) break;
        child.lastScore = sc;
        previewGroups.push({
          group: child,
          score: sc,
          isExact: false,
          pv: extractPvFromTT(pLo, pHi, oLo, oHi, child.sq, 10),
        });
      }
      if (!ctx.aborted && previewGroups.length === rootChildren.length) {
        rootChildren.sort((a, b) => b.lastScore - a.lastScore);
        latestResult = buildResultSnapshot(
          expandGroupScores(previewGroups),
          Math.min(4, emptyCount),
          false,
          ctx,
          options.jobId,
          false,
          preferredTieSq
        );
        options.onProgress(latestResult);
      }
    }

    // Exact solve every unique symmetry class
    const exactGroups: Array<{
      group: RootEquivalenceGroup;
      score: number;
      isExact: boolean;
      pv: number[];
    }> = [];
    let completedExact = true;

    for (const child of rootChildren) {
      const sc = -negamaxExact(
        child.nextOLo,
        child.nextOHi,
        child.nextPLo,
        child.nextPHi,
        -EXACT_INF,
        EXACT_INF,
        emptyCount - 1,
        1,
        false,
        ctx
      ) | 0;
      if (ctx.aborted) {
        completedExact = false;
        break;
      }
      exactGroups.push({
        group: child,
        score: sc,
        isExact: true,
        pv: extractPvFromTT(pLo, pHi, oLo, oHi, child.sq, Math.min(12, emptyCount)),
      });
    }

    if (completedExact && exactGroups.length === rootChildren.length) {
      const finalExact = buildResultSnapshot(
        expandGroupScores(exactGroups),
        emptyCount,
        true,
        ctx,
        options.jobId,
        false,
        preferredTieSq
      );
      return finalExact;
    }

    // If timed out mid-exact-solve, return the best completed snapshot (or partial exact if we have all)
    if (latestResult) {
      return latestResult;
    }
  }

  // Phase 1 & 2: Iterative Deepening Midgame Search (all unique root symmetry classes evaluated!)
  const maxMidDepth = Math.min(targetDepth, emptyCount);
  const depths: number[] = [];
  if (maxMidDepth >= 2) depths.push(2);
  for (let d = 4; d <= maxMidDepth; d += d < 8 ? 2 : 1) {
    depths.push(d);
  }
  if (depths.length === 0 || depths[depths.length - 1] !== maxMidDepth) {
    depths.push(maxMidDepth);
  }

  for (const depth of depths) {
    const iterGroups: Array<{
      group: RootEquivalenceGroup;
      score: number;
      isExact: boolean;
      pv: number[];
    }> = [];
    let iterComplete = true;

    for (const child of rootChildren) {
      const sc = -negamaxMidgame(
        child.nextOLo,
        child.nextOHi,
        child.nextPLo,
        child.nextPHi,
        depth - 1,
        -INF,
        INF,
        emptyCount - 1,
        1,
        false,
        ctx
      ) | 0;
      if (ctx.aborted) {
        iterComplete = false;
        break;
      }
      child.lastScore = sc;
      iterGroups.push({
        group: child,
        score: sc,
        isExact: false,
        pv: extractPvFromTT(pLo, pHi, oLo, oHi, child.sq, Math.min(10, depth)),
      });
    }

    if (!iterComplete) break;

    const iterScores = expandGroupScores(iterGroups);

    // Reorder root groups for next iteration
    rootChildren.sort((a, b) => b.lastScore - a.lastScore);

    latestResult = buildResultSnapshot(
      iterScores,
      depth,
      false,
      ctx,
      options.jobId,
      hasValidBookMove && iterScores.some((m) => m.square === bookMove),
      preferredTieSq
    );

    if (options.onProgress) {
      options.onProgress(latestResult);
    }

    // If opening book hit and we've already evaluated all moves to depth >= 8, we can stop early on fast preset
    if (hasValidBookMove && depth >= Math.min(8, maxMidDepth) && options.preset === 'fast') {
      break;
    }

    // Stop early if less than 25% of time budget remains before starting a deeper ply
    if (Date.now() - startTime > maxTimeMs * 0.72 && depth >= 4) {
      break;
    }
  }

  if (latestResult) {
    return latestResult;
  }

  // Emergency fallback (e.g. instant abort): static 1-ply scores
  const fallbackGroups = rootChildren.map((child) => ({
    group: child,
    score: -evaluateOthello(
      child.nextOLo,
      child.nextOHi,
      child.nextPLo,
      child.nextPHi,
      emptyCount - 1
    ) | 0,
    isExact: false,
    pv: [child.sq],
  }));

  return buildResultSnapshot(
    expandGroupScores(fallbackGroups),
    1,
    false,
    ctx,
    options.jobId,
    hasValidBookMove,
    preferredTieSq
  );
}

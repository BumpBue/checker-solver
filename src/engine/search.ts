import {
  formatMoveNotation,
  generateCaptureMoves,
  generateLegalMoves,
  makeMoveInPlace,
  unmakeMoveInPlace,
} from './board';
import { evaluateBoard } from './eval';
import {
  Color,
  isKing,
  Move,
  oppositeColor,
  RuleConfig,
  SearchOptions,
  SearchResult,
} from './types';
import { computeZobristHash, getPieceZobristKey, getTurnZobristKey } from './zobrist';

export const MATE_SCORE = 100000;
const INF = 10000000;
const TT_SIZE = 1 << 19; // 524,288 entries
const TT_MASK = TT_SIZE - 1;

const TT_EMPTY = 0;
const TT_EXACT = 1;
const TT_LOWER = 2;
const TT_UPPER = 3;

const MAX_PLY = 64;

function scoreToTT(score: number, ply: number): number {
  if (score > MATE_SCORE - 1000) return score + ply;
  if (score < -MATE_SCORE + 1000) return score - ply;
  return score;
}

function scoreFromTT(score: number, ply: number): number {
  if (score > MATE_SCORE - 1000) return score - ply;
  if (score < -MATE_SCORE + 1000) return score + ply;
  return score;
}

class SearchContext {
  board: Int8Array;
  rule: RuleConfig;
  startTime: number;
  maxTimeMs: number;
  nodes = 0;
  aborted = false;
  shouldStop?: () => boolean;

  // Transposition Table
  ttHash = new BigUint64Array(TT_SIZE);
  ttDepth = new Int8Array(TT_SIZE);
  ttScore = new Int32Array(TT_SIZE);
  ttFlag = new Uint8Array(TT_SIZE);
  ttFrom = new Int16Array(TT_SIZE);
  ttTo = new Int16Array(TT_SIZE);
  ttCapsLen = new Int8Array(TT_SIZE);

  // Killer moves: 2 slots per ply
  killerFrom = new Int16Array(MAX_PLY * 2).fill(-1);
  killerTo = new Int16Array(MAX_PLY * 2).fill(-1);

  // History heuristic: [from * 100 + to]
  history = new Int32Array(100 * 100);

  // Repetition tracking
  pathHashes: bigint[] = [];

  // PV table
  pvTable: (Move | null)[][] = Array.from({ length: MAX_PLY }, () =>
    new Array<Move | null>(MAX_PLY).fill(null)
  );
  pvLength = new Int32Array(MAX_PLY);

  constructor(
    board: Int8Array,
    rule: RuleConfig,
    maxTimeMs: number,
    shouldStop?: () => boolean
  ) {
    this.board = new Int8Array(board);
    this.rule = rule;
    this.startTime = performance.now();
    this.maxTimeMs = maxTimeMs;
    this.shouldStop = shouldStop;
  }

  checkTime(): boolean {
    if ((this.nodes & 2047) === 0) {
      if (this.shouldStop && this.shouldStop()) {
        this.aborted = true;
        return true;
      }
      if (performance.now() - this.startTime >= this.maxTimeMs) {
        this.aborted = true;
        return true;
      }
    }
    return this.aborted;
  }

  isRepetition(hash: bigint): boolean {
    let count = 0;
    for (let i = this.pathHashes.length - 2; i >= 0; i -= 2) {
      if (this.pathHashes[i] === hash) {
        count++;
        if (count >= 2) return true;
      }
    }
    return false;
  }

  storeKiller(ply: number, move: Move): void {
    if (ply >= MAX_PLY || move.captures.length > 0) return;
    const idx = ply * 2;
    if (this.killerFrom[idx] !== move.from || this.killerTo[idx] !== move.to) {
      this.killerFrom[idx + 1] = this.killerFrom[idx];
      this.killerTo[idx + 1] = this.killerTo[idx];
      this.killerFrom[idx] = move.from;
      this.killerTo[idx] = move.to;
    }
  }

  scoreMoves(
    moves: Move[],
    ply: number,
    ttFrom: number,
    ttTo: number,
    ttCapsLen: number
  ): Int32Array {
    const scores = new Int32Array(moves.length);
    const kIdx = ply < MAX_PLY ? ply * 2 : -1;

    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      if (
        ttFrom !== -1 &&
        m.from === ttFrom &&
        m.to === ttTo &&
        m.captures.length === ttCapsLen
      ) {
        scores[i] = 1000000;
        continue;
      }

      if (m.captures.length > 0) {
        let kingBonus = 0;
        for (let c = 0; c < m.captures.length; c++) {
          if (isKing(this.board[m.captures[c]])) kingBonus += 500;
        }
        scores[i] = 500000 + m.captures.length * 1000 + kingBonus;
        continue;
      }

      if (m.promotes) {
        scores[i] = 400000;
        continue;
      }

      if (kIdx >= 0) {
        if (this.killerFrom[kIdx] === m.from && this.killerTo[kIdx] === m.to) {
          scores[i] = 200000;
          continue;
        }
        if (
          this.killerFrom[kIdx + 1] === m.from &&
          this.killerTo[kIdx + 1] === m.to
        ) {
          scores[i] = 150000;
          continue;
        }
      }

      scores[i] = this.history[m.from * 100 + m.to];
    }

    return scores;
  }

  sortMoveAt(moves: Move[], scores: Int32Array, index: number): void {
    let bestIdx = index;
    let bestScore = scores[index];
    for (let i = index + 1; i < moves.length; i++) {
      if (scores[i] > bestScore) {
        bestScore = scores[i];
        bestIdx = i;
      }
    }
    if (bestIdx !== index) {
      const tmpM = moves[index];
      moves[index] = moves[bestIdx];
      moves[bestIdx] = tmpM;

      const tmpS = scores[index];
      scores[index] = scores[bestIdx];
      scores[bestIdx] = tmpS;
    }
  }

  updateHashForMove(
    hash: bigint,
    move: Move,
    movedPiece: number,
    newPiece: number,
    capturedPieces: number[]
  ): bigint {
    let h = hash ^ getTurnZobristKey();
    h ^= getPieceZobristKey(move.from, movedPiece);
    h ^= getPieceZobristKey(move.to, newPiece);
    for (let i = 0; i < move.captures.length; i++) {
      h ^= getPieceZobristKey(move.captures[i], capturedPieces[i]);
    }
    return h;
  }

  quiesce(
    turn: Color,
    alpha: number,
    beta: number,
    ply: number
  ): number {
    this.nodes++;
    if (this.checkTime()) return 0;

    const captures = generateCaptureMoves(this.board, turn, this.rule);

    if (this.rule.forcedCapture) {
      // Forced capture: MUST search captures if any exist (no stand-pat)
      if (captures.length === 0) {
        return evaluateBoard(this.board, turn, this.rule);
      }
      if (ply >= MAX_PLY - 1) {
        return evaluateBoard(this.board, turn, this.rule);
      }
    } else {
      // Non-forced capture: Stand-Pat is legal
      const standPat = evaluateBoard(this.board, turn, this.rule);
      if (standPat >= beta) return beta;
      if (standPat > alpha) alpha = standPat;
      if (captures.length === 0 || ply >= MAX_PLY - 1) {
        return alpha;
      }
    }

    const scores = this.scoreMoves(captures, ply, -1, -1, -1);
    const nextTurn = oppositeColor(turn);

    for (let i = 0; i < captures.length; i++) {
      this.sortMoveAt(captures, scores, i);
      const move = captures[i];
      const undo = makeMoveInPlace(this.board, move);
      const score = -this.quiesce(nextTurn, -beta, -alpha, ply + 1);
      unmakeMoveInPlace(this.board, undo);

      if (this.aborted) return 0;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }

    return alpha;
  }

  negamax(
    turn: Color,
    depth: number,
    alpha: number,
    beta: number,
    ply: number,
    hash: bigint
  ): number {
    if (ply < MAX_PLY) this.pvLength[ply] = ply;
    this.nodes++;
    if (this.checkTime()) return 0;

    if (ply > 0 && this.isRepetition(hash)) {
      return 0;
    }

    const origAlpha = alpha;
    const ttIdx = Number(hash & BigInt(TT_MASK));
    let ttBestFrom = -1;
    let ttBestTo = -1;
    let ttBestCaps = -1;

    if (this.ttFlag[ttIdx] !== TT_EMPTY && this.ttHash[ttIdx] === hash) {
      ttBestFrom = this.ttFrom[ttIdx];
      ttBestTo = this.ttTo[ttIdx];
      ttBestCaps = this.ttCapsLen[ttIdx];

      if (ply > 0 && this.ttDepth[ttIdx] >= depth) {
        const ttVal = scoreFromTT(this.ttScore[ttIdx], ply);
        const flag = this.ttFlag[ttIdx];
        if (flag === TT_EXACT) return ttVal;
        if (flag === TT_LOWER && ttVal > alpha) alpha = ttVal;
        else if (flag === TT_UPPER && ttVal < beta) beta = ttVal;
        if (alpha >= beta) return ttVal;
      }
    }

    if (depth <= 0 || ply >= MAX_PLY - 1) {
      return this.quiesce(turn, alpha, beta, ply);
    }

    const moves = generateLegalMoves(this.board, turn, this.rule);
    if (moves.length === 0) {
      return -MATE_SCORE + ply;
    }

    const scores = this.scoreMoves(
      moves,
      ply,
      ttBestFrom,
      ttBestTo,
      ttBestCaps
    );
    const nextTurn = oppositeColor(turn);
    let bestScore = -INF;
    let bestMove: Move | null = null;

    for (let i = 0; i < moves.length; i++) {
      this.sortMoveAt(moves, scores, i);
      const move = moves[i];
      const undo = makeMoveInPlace(this.board, move);
      const nextHash = this.updateHashForMove(
        hash,
        move,
        undo.movedPiece,
        undo.newPiece,
        undo.capturedPieces
      );
      this.pathHashes.push(nextHash);

      let score: number;
      if (i === 0) {
        score = -this.negamax(nextTurn, depth - 1, -beta, -alpha, ply + 1, nextHash);
      } else {
        // Principal Variation Search (zero-window)
        score = -this.negamax(
          nextTurn,
          depth - 1,
          -alpha - 1,
          -alpha,
          ply + 1,
          nextHash
        );
        if (!this.aborted && score > alpha && score < beta) {
          score = -this.negamax(
            nextTurn,
            depth - 1,
            -beta,
            -alpha,
            ply + 1,
            nextHash
          );
        }
      }

      this.pathHashes.pop();
      unmakeMoveInPlace(this.board, undo);

      if (this.aborted) return 0;

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;

        if (score > alpha) {
          alpha = score;

          if (ply < MAX_PLY) {
            this.pvTable[ply][ply] = move;
            const childLen = this.pvLength[ply + 1];
            for (let j = ply + 1; j < childLen; j++) {
              this.pvTable[ply][j] = this.pvTable[ply + 1][j];
            }
            this.pvLength[ply] = childLen;
          }

          if (alpha >= beta) {
            this.storeKiller(ply, move);
            if (move.captures.length === 0) {
              this.history[move.from * 100 + move.to] += depth * depth;
            }
            break;
          }
        }
      }
    }

    // Store in TT
    this.ttHash[ttIdx] = hash;
    this.ttDepth[ttIdx] = depth;
    this.ttScore[ttIdx] = scoreToTT(bestScore, ply);
    if (bestScore <= origAlpha) {
      this.ttFlag[ttIdx] = TT_UPPER;
    } else if (bestScore >= beta) {
      this.ttFlag[ttIdx] = TT_LOWER;
    } else {
      this.ttFlag[ttIdx] = TT_EXACT;
    }
    if (bestMove) {
      this.ttFrom[ttIdx] = bestMove.from;
      this.ttTo[ttIdx] = bestMove.to;
      this.ttCapsLen[ttIdx] = bestMove.captures.length;
    }

    return bestScore;
  }

  extractPV(ply: number): Move[] {
    const pv: Move[] = [];
    const len = this.pvLength[ply];
    for (let i = ply; i < len; i++) {
      const m = this.pvTable[ply][i];
      if (m) pv.push(m);
    }
    return pv;
  }
}

export function searchBestMove(
  board: Int8Array,
  turn: Color,
  rule: RuleConfig,
  options: SearchOptions = {}
): SearchResult {
  const maxDepth = Math.min(options.maxDepth ?? 16, 20);
  const maxTimeMs = options.maxTimeMs ?? 3000;
  const ctx = new SearchContext(board, rule, maxTimeMs, options.shouldStop);
  const rootHash = computeZobristHash(ctx.board, turn, rule);
  ctx.pathHashes.push(rootHash);

  const rootMoves = generateLegalMoves(ctx.board, turn, rule);
  if (rootMoves.length === 0) {
    return {
      depth: 0,
      score: -MATE_SCORE,
      bestMove: null,
      topMoves: [],
      pv: [],
      nodes: 1,
      nps: 0,
      timeMs: Math.max(1, Math.round(performance.now() - ctx.startTime)),
      mateIn: 0,
    };
  }

  let bestResult: SearchResult = {
    depth: 0,
    score: 0,
    bestMove: rootMoves[0],
    topMoves: [
      {
        move: rootMoves[0],
        score: 0,
        pv: [rootMoves[0]],
        notation: formatMoveNotation(rootMoves[0], rule.boardSize),
      },
    ],
    pv: [rootMoves[0]],
    nodes: 0,
    nps: 0,
    timeMs: 0,
  };

  let prevScore = 0;
  const nextTurn = oppositeColor(turn);

  for (let depth = 1; depth <= maxDepth; depth++) {
    let alpha = -INF;
    let beta = INF;
    const window = 60;

    if (depth >= 5 && Math.abs(prevScore) < MATE_SCORE - 1000) {
      alpha = prevScore - window;
      beta = prevScore + window;
    }

    let rootCandidates: { move: Move; score: number; pv: Move[] }[] = [];
    let retryFullWindow = true;

    while (retryFullWindow) {
      retryFullWindow = false;
      rootCandidates = [];

      // Order root moves: previous best first, then captures, etc.
      const ttIdx = Number(rootHash & BigInt(TT_MASK));
      const ttFrom =
        ctx.ttHash[ttIdx] === rootHash ? ctx.ttFrom[ttIdx] : -1;
      const ttTo = ctx.ttHash[ttIdx] === rootHash ? ctx.ttTo[ttIdx] : -1;
      const ttCaps =
        ctx.ttHash[ttIdx] === rootHash ? ctx.ttCapsLen[ttIdx] : -1;

      const scores = ctx.scoreMoves(rootMoves, 0, ttFrom, ttTo, ttCaps);
      let localAlpha = alpha;

      for (let i = 0; i < rootMoves.length; i++) {
        ctx.sortMoveAt(rootMoves, scores, i);
        const move = rootMoves[i];
        const undo = makeMoveInPlace(ctx.board, move);
        const nextHash = ctx.updateHashForMove(
          rootHash,
          move,
          undo.movedPiece,
          undo.newPiece,
          undo.capturedPieces
        );
        ctx.pathHashes.push(nextHash);

        let score: number;
        if (i === 0) {
          score = -ctx.negamax(nextTurn, depth - 1, -beta, -localAlpha, 1, nextHash);
        } else {
          // For top-3 accuracy, search first 3 moves with slightly wider or full window if needed
          score = -ctx.negamax(
            nextTurn,
            depth - 1,
            -localAlpha - 1,
            -localAlpha,
            1,
            nextHash
          );
          if (!ctx.aborted && score > localAlpha && score < beta) {
            score = -ctx.negamax(
              nextTurn,
              depth - 1,
              -beta,
              -localAlpha,
              1,
              nextHash
            );
          }
        }

        const childPv = [move, ...ctx.extractPV(1)];
        ctx.pathHashes.pop();
        unmakeMoveInPlace(ctx.board, undo);

        if (ctx.aborted) break;

        rootCandidates.push({ move, score, pv: childPv });
        if (score > localAlpha) {
          localAlpha = score;
        }
      }

      if (ctx.aborted) break;

      if (rootCandidates.length > 0) {
        rootCandidates.sort((a, b) => b.score - a.score);
        const topScore = rootCandidates[0].score;
        if (topScore <= alpha || topScore >= beta) {
          alpha = -INF;
          beta = INF;
          retryFullWindow = true;
        }
      }
    }

    if (ctx.aborted) break;

    rootCandidates.sort((a, b) => b.score - a.score);
    const best = rootCandidates[0];
    prevScore = best.score;

    // Update TT for root
    const ttIdx = Number(rootHash & BigInt(TT_MASK));
    ctx.ttHash[ttIdx] = rootHash;
    ctx.ttDepth[ttIdx] = depth;
    ctx.ttScore[ttIdx] = best.score;
    ctx.ttFlag[ttIdx] = TT_EXACT;
    ctx.ttFrom[ttIdx] = best.move.from;
    ctx.ttTo[ttIdx] = best.move.to;
    ctx.ttCapsLen[ttIdx] = best.move.captures.length;

    const elapsedMs = Math.max(1, Math.round(performance.now() - ctx.startTime));
    const nps = Math.round((ctx.nodes * 1000) / elapsedMs);

    let mateIn: number | undefined;
    if (Math.abs(best.score) > MATE_SCORE - 1000) {
      const plyToMate = MATE_SCORE - Math.abs(best.score);
      mateIn = Math.ceil(plyToMate / 2);
    }

    bestResult = {
      depth,
      score: best.score,
      bestMove: best.move,
      topMoves: rootCandidates.slice(0, 3).map((c) => ({
        move: c.move,
        score: c.score,
        pv: c.pv,
        notation: formatMoveNotation(c.move, rule.boardSize),
      })),
      pv: best.pv,
      nodes: ctx.nodes,
      nps,
      timeMs: elapsedMs,
      mateIn,
    };

    if (options.onProgress) {
      options.onProgress(bestResult);
    }

    // Stop early if forced mate found at shallow depth or only 1 legal move
    if (rootMoves.length === 1 && depth >= 4) break;
    if (mateIn !== undefined && mateIn <= Math.ceil(depth / 2)) break;
  }

  return bestResult;
}

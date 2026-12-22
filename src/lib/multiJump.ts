import { Color, colorToSign, EMPTY, isKing, Move, RuleConfig } from '@/engine/types';

export interface ChainState {
  originSq: number;
  pathSoFar: number[];
  capturesSoFar: number[];
  promotedMidChain: boolean;
}

export interface ChainTargetInfo {
  nextStepTargets: Set<number>;
  shortcutTargets: Set<number>;
  canStopHereMove: Move | null;
  matchingMoves: Move[];
}

export type ChainAdvanceOutcome =
  | { status: 'completed'; move: Move }
  | { status: 'advanced'; chainState: ChainState }
  | { status: 'invalid' };

function isPromotionRow(row: number, sign: 1 | -1, boardSize: number): boolean {
  return sign === 1 ? row === 0 : row === boardSize - 1;
}

export function getMandatoryCaptureOrigins(
  legalMoves: Move[],
  rule: RuleConfig
): Set<number> {
  const origins = new Set<number>();
  if (!rule.forcedCapture) return origins;
  const hasAnyCapture = legalMoves.some((m) => m.captures.length > 0);
  if (!hasAnyCapture) return origins;
  for (const m of legalMoves) {
    if (m.captures.length > 0) {
      origins.add(m.from);
    }
  }
  return origins;
}

export function createInitialChain(originSq: number): ChainState {
  return {
    originSq,
    pathSoFar: [originSq],
    capturesSoFar: [],
    promotedMidChain: false,
  };
}

export function isMidChainCapture(chain: ChainState | null): boolean {
  return chain !== null && chain.pathSoFar.length >= 2;
}

export function getMatchingMovesForChain(
  legalMoves: Move[],
  chain: ChainState | null
): Move[] {
  if (!chain || chain.pathSoFar.length === 0) return [];
  const prefix = chain.pathSoFar;
  return legalMoves.filter((m) => {
    if (m.path.length < prefix.length) return false;
    for (let i = 0; i < prefix.length; i++) {
      if (m.path[i] !== prefix[i]) return false;
    }
    return true;
  });
}

export function getTargetsForChain(
  legalMoves: Move[],
  chain: ChainState | null
): ChainTargetInfo {
  const nextStepTargets = new Set<number>();
  const shortcutTargets = new Set<number>();
  if (!chain) {
    return {
      nextStepTargets,
      shortcutTargets,
      canStopHereMove: null,
      matchingMoves: [],
    };
  }

  const matchingMoves = getMatchingMovesForChain(legalMoves, chain);
  const k = chain.pathSoFar.length;

  let canStopHereMove: Move | null = null;
  for (const m of matchingMoves) {
    if (m.path.length === k && k >= 2) {
      canStopHereMove = m;
    } else if (m.path.length > k) {
      nextStepTargets.add(m.path[k]);
    }
  }

  // From initial piece selection (k === 1), also allow 1-action direct jump to unambiguous final landing squares
  if (k === 1) {
    const finalCounts = new Map<number, Move[]>();
    for (const m of matchingMoves) {
      if (m.path.length > 2) {
        const list = finalCounts.get(m.to);
        if (list) list.push(m);
        else finalCounts.set(m.to, [m]);
      }
    }
    for (const [destSq, movesToDest] of finalCounts.entries()) {
      if (movesToDest.length === 1 && !nextStepTargets.has(destSq)) {
        shortcutTargets.add(destSq);
      }
    }
  }

  return {
    nextStepTargets,
    shortcutTargets,
    canStopHereMove,
    matchingMoves,
  };
}

export function advanceChain(
  board: Int8Array,
  turn: Color,
  rule: RuleConfig,
  legalMoves: Move[],
  chain: ChainState,
  targetSq: number
): ChainAdvanceOutcome {
  const { nextStepTargets, shortcutTargets, canStopHereMove, matchingMoves } =
    getTargetsForChain(legalMoves, chain);
  const k = chain.pathSoFar.length;
  const currentSq = chain.pathSoFar[k - 1];

  // Clicking the current mid-chain square when stopping is legal (non-forced capture) finishes the move
  if (k >= 2 && targetSq === currentSq && canStopHereMove) {
    return { status: 'completed', move: canStopHereMove };
  }

  if (nextStepTargets.has(targetSq)) {
    const nextMatches = matchingMoves.filter(
      (m) => m.path.length > k && m.path[k] === targetSq
    );
    const furtherMatches = nextMatches.filter((m) => m.path.length > k + 1);
    const exactMatch = nextMatches.find((m) => m.path.length === k + 1) ?? null;

    if (furtherMatches.length === 0 && exactMatch) {
      return { status: 'completed', move: exactMatch };
    }

    if (furtherMatches.length > 0) {
      const sample = furtherMatches[0];
      const nextCaptures = sample.captures.slice(0, k);
      const originPiece = board[chain.originSq];
      const sign = colorToSign(turn);
      const targetRow = Math.floor(targetSq / rule.boardSize);
      const promotedNow =
        chain.promotedMidChain ||
        (!isKing(originPiece) &&
          rule.midJumpPromotion &&
          isPromotionRow(targetRow, sign, rule.boardSize));

      return {
        status: 'advanced',
        chainState: {
          originSq: chain.originSq,
          pathSoFar: [...chain.pathSoFar, targetSq],
          capturesSoFar: nextCaptures,
          promotedMidChain: promotedNow,
        },
      };
    }
  }

  if (k === 1 && shortcutTargets.has(targetSq)) {
    const directMove = matchingMoves.find(
      (m) => m.path.length > 2 && m.to === targetSq
    );
    if (directMove) {
      return { status: 'completed', move: directMove };
    }
  }

  return { status: 'invalid' };
}

export function getMidChainBoard(
  board: Int8Array,
  turn: Color,
  rule: RuleConfig,
  chain: ChainState | null
): { board: Int8Array; pendingCaptures: number[] } {
  if (!chain || chain.pathSoFar.length < 2) {
    return { board, pendingCaptures: [] };
  }

  const next = new Int8Array(board);
  const originPiece = next[chain.originSq];
  const sign = colorToSign(turn);
  const currentSq = chain.pathSoFar[chain.pathSoFar.length - 1];

  next[chain.originSq] = EMPTY;

  const pendingCaptures: number[] = [];
  if (rule.removeCapturedDuringJump) {
    for (const capSq of chain.capturesSoFar) {
      next[capSq] = EMPTY;
    }
  } else {
    pendingCaptures.push(...chain.capturesSoFar);
  }

  next[currentSq] = chain.promotedMidChain ? sign * 2 : originPiece;
  return { board: next, pendingCaptures };
}

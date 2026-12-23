import { canKingFlyChainCapture, canKingFlyFirstCapture } from './rules';
import {
  BLACK_MAN,
  Color,
  colorToSign,
  EMPTY,
  isKing,
  Move,
  RED_MAN,
  RuleConfig,
} from './types';

export interface UndoInfo {
  from: number;
  to: number;
  movedPiece: number;
  newPiece: number;
  captures: number[];
  capturedPieces: number[];
}

export function createInitialBoard(rule: RuleConfig): Int8Array {
  const size = rule.boardSize;
  const board = new Int8Array(size * size);
  const maxValidRows = Math.max(1, Math.floor((size - 2) / 2));
  const rows = Math.min(rule.startingRows, maxValidRows);

  if (rule.orthogonal) {
    // Turkish Dama: rows 1..rows for Black, rows (size-1-rows)..(size-2) for Red, all columns playable
    const orthoRows = Math.min(rows, Math.max(1, Math.floor((size - 2) / 2) - (size === 8 ? 1 : 0)));
    for (let r = 1; r <= orthoRows; r++) {
      for (let c = 0; c < size; c++) {
        board[r * size + c] = BLACK_MAN;
      }
    }
    for (let r = size - 1 - orthoRows; r <= size - 2; r++) {
      for (let c = 0; c < size; c++) {
        board[r * size + c] = RED_MAN;
      }
    }
    return board;
  }

  // Diagonal variants: playable squares have (r + c) % 2 === 1
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < size; c++) {
      if ((r + c) % 2 === 1) {
        board[r * size + c] = BLACK_MAN;
      }
    }
  }
  for (let r = size - rows; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if ((r + c) % 2 === 1) {
        board[r * size + c] = RED_MAN;
      }
    }
  }
  return board;
}

export function cloneBoard(board: Int8Array): Int8Array {
  return new Int8Array(board);
}

export function applyMove(board: Int8Array, move: Move): Int8Array {
  const next = new Int8Array(board);
  const piece = next[move.from];
  next[move.from] = EMPTY;
  for (let i = 0; i < move.captures.length; i++) {
    next[move.captures[i]] = EMPTY;
  }
  const sign = piece > 0 ? 1 : -1;
  next[move.to] = move.promotes ? sign * 2 : piece;
  return next;
}

export function makeMoveInPlace(board: Int8Array, move: Move): UndoInfo {
  const movedPiece = board[move.from];
  const sign = movedPiece > 0 ? 1 : -1;
  const newPiece = move.promotes ? sign * 2 : movedPiece;
  const capturedPieces: number[] = new Array(move.captures.length);

  board[move.from] = EMPTY;
  for (let i = 0; i < move.captures.length; i++) {
    const capSq = move.captures[i];
    capturedPieces[i] = board[capSq];
    board[capSq] = EMPTY;
  }
  board[move.to] = newPiece;

  return {
    from: move.from,
    to: move.to,
    movedPiece,
    newPiece,
    captures: move.captures,
    capturedPieces,
  };
}

export function unmakeMoveInPlace(board: Int8Array, undo: UndoInfo): void {
  board[undo.to] = EMPTY;
  for (let i = 0; i < undo.captures.length; i++) {
    board[undo.captures[i]] = undo.capturedPieces[i];
  }
  board[undo.from] = undo.movedPiece;
}

export function squareToAlgebraic(sq: number, boardSize: number): string {
  const r = Math.floor(sq / boardSize);
  const c = sq % boardSize;
  const colChar = String.fromCharCode(65 + c);
  const rank = boardSize - r;
  return `${colChar}${rank}`;
}

export function formatMoveNotation(move: Move, boardSize: number): string {
  const sep = move.captures.length > 0 ? ' x ' : ' - ';
  return move.path.map((sq) => squareToAlgebraic(sq, boardSize)).join(sep);
}

const DIAG_DIRS: readonly [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const ORTHO_DIRS: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

function isPromotionRow(row: number, sign: 1 | -1, boardSize: number): boolean {
  return sign === 1 ? row === 0 : row === boardSize - 1;
}

function getManForwardRowDelta(sign: 1 | -1): number {
  return sign === 1 ? -1 : 1;
}

function getManCaptureDirs(
  sign: 1 | -1,
  rule: RuleConfig
): [number, number][] {
  const fwd = getManForwardRowDelta(sign);
  if (rule.orthogonal) {
    const dirs: [number, number][] = [[fwd, 0]];
    if (rule.menMoveSideways) {
      dirs.push([0, -1], [0, 1]);
    }
    if (rule.menCaptureBackward) {
      dirs.push([-fwd, 0]);
    }
    return dirs;
  }
  if (rule.menCaptureBackward) {
    return [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ];
  }
  return [
    [fwd, -1],
    [fwd, 1],
  ];
}

function getManQuietDirs(sign: 1 | -1, rule: RuleConfig): [number, number][] {
  const fwd = getManForwardRowDelta(sign);
  if (rule.orthogonal) {
    const dirs: [number, number][] = [[fwd, 0]];
    if (rule.menMoveSideways) {
      dirs.push([0, -1], [0, 1]);
    }
    return dirs;
  }
  return [
    [fwd, -1],
    [fwd, 1],
  ];
}

export function generateCaptureMoves(
  board: Int8Array,
  turn: Color,
  rule: RuleConfig
): Move[] {
  const size = rule.boardSize;
  const sign = colorToSign(turn);
  const allDirs = rule.orthogonal ? ORTHO_DIRS : DIAG_DIRS;
  const manCapDirs = getManCaptureDirs(sign, rule);
  const rawCaptures: { move: Move; kingCaptures: number; firstKingCapIdx: number; starterIsKing: boolean }[] = [];

  for (let sq = 0; sq < size * size; sq++) {
    const piece = board[sq];
    if (piece === 0 || piece * sign <= 0) continue;

    const starterIsKing = isKing(piece);
    const startRow = Math.floor(sq / size);
    const startCol = sq % size;

    // Temporarily vacate starting square so a multi-jump can loop back to it if needed
    board[sq] = EMPTY;

    const path: number[] = [sq];
    const captures: number[] = [];
    const capturedSet = new Set<number>();

    const dfs = (
      r: number,
      c: number,
      curIsKing: boolean,
      hasPromoted: boolean,
      prevDr: number,
      prevDc: number,
      kingCapCount: number,
      firstKingCapIdx: number
    ): boolean => {
      let foundContinuation = false;

      if (!curIsKing) {
        for (let d = 0; d < manCapDirs.length; d++) {
          const [dr, dc] = manCapDirs[d];
          if (rule.orthogonal && prevDr === -dr && prevDc === -dc) continue;

          const vr = r + dr;
          const vc = c + dc;
          const lr = r + 2 * dr;
          const lc = c + 2 * dc;
          if (lr < 0 || lr >= size || lc < 0 || lc >= size) continue;

          const vIdx = vr * size + vc;
          const lIdx = lr * size + lc;
          const victim = board[vIdx];

          if (
            victim !== 0 &&
            victim * sign < 0 &&
            board[lIdx] === EMPTY &&
            !capturedSet.has(vIdx) &&
            (rule.menCanCaptureKings || !isKing(victim))
          ) {
            foundContinuation = true;
            const victimIsKing = isKing(victim);
            const nextKingCapCount = kingCapCount + (victimIsKing ? 1 : 0);
            const nextFirstKingCapIdx =
              firstKingCapIdx === -1 && victimIsKing
                ? captures.length
                : firstKingCapIdx;

            capturedSet.add(vIdx);
            captures.push(vIdx);
            path.push(lIdx);

            const savedVictim = victim;
            if (rule.removeCapturedDuringJump) {
              board[vIdx] = EMPTY;
            }

            const hitPromo = isPromotionRow(lr, sign, size);
            const nextIsKing =
              curIsKing || (rule.midJumpPromotion && hitPromo);
            const nextPromoted =
              hasPromoted || (rule.midJumpPromotion && hitPromo);

            const deeper = dfs(
              lr,
              lc,
              nextIsKing,
              nextPromoted,
              dr,
              dc,
              nextKingCapCount,
              nextFirstKingCapIdx
            );

            if (!deeper || !rule.forcedCapture) {
              const finalPromotes =
                nextPromoted || (!curIsKing && isPromotionRow(lr, sign, size));
              rawCaptures.push({
                move: {
                  from: sq,
                  to: lIdx,
                  path: path.slice(),
                  captures: captures.slice(),
                  promotes: finalPromotes,
                },
                kingCaptures: nextKingCapCount,
                firstKingCapIdx: nextFirstKingCapIdx,
                starterIsKing,
              });
            }

            if (rule.removeCapturedDuringJump) {
              board[vIdx] = savedVictim;
            }
            path.pop();
            captures.pop();
            capturedSet.delete(vIdx);
          }
        }
      } else if (!rule.flyingKing) {
        // Short-step king capture (US, Italian)
        for (let d = 0; d < allDirs.length; d++) {
          const [dr, dc] = allDirs[d];
          const vr = r + dr;
          const vc = c + dc;
          const lr = r + 2 * dr;
          const lc = c + 2 * dc;
          if (lr < 0 || lr >= size || lc < 0 || lc >= size) continue;

          const vIdx = vr * size + vc;
          const lIdx = lr * size + lc;
          const victim = board[vIdx];

          if (
            victim !== 0 &&
            victim * sign < 0 &&
            board[lIdx] === EMPTY &&
            !capturedSet.has(vIdx)
          ) {
            foundContinuation = true;
            const victimIsKing = isKing(victim);
            const nextKingCapCount = kingCapCount + (victimIsKing ? 1 : 0);
            const nextFirstKingCapIdx =
              firstKingCapIdx === -1 && victimIsKing
                ? captures.length
                : firstKingCapIdx;

            capturedSet.add(vIdx);
            captures.push(vIdx);
            path.push(lIdx);

            const savedVictim = victim;
            if (rule.removeCapturedDuringJump) {
              board[vIdx] = EMPTY;
            }

            const deeper = dfs(
              lr,
              lc,
              true,
              hasPromoted,
              dr,
              dc,
              nextKingCapCount,
              nextFirstKingCapIdx
            );

            if (!deeper || !rule.forcedCapture) {
              rawCaptures.push({
                move: {
                  from: sq,
                  to: lIdx,
                  path: path.slice(),
                  captures: captures.slice(),
                  promotes: hasPromoted,
                },
                kingCaptures: nextKingCapCount,
                firstKingCapIdx: nextFirstKingCapIdx,
                starterIsKing,
              });
            }

            if (rule.removeCapturedDuringJump) {
              board[vIdx] = savedVictim;
            }
            path.pop();
            captures.pop();
            capturedSet.delete(vIdx);
          }
        }
      } else {
        // Flying king capture (respects separate Jump #1 vs Jump #2+ flying-approach flags)
        const isChainStep = captures.length > 0;
        const canFlyBeforeVictim = isChainStep
          ? canKingFlyChainCapture(rule)
          : canKingFlyFirstCapture(rule);

        for (let d = 0; d < allDirs.length; d++) {
          const [dr, dc] = allDirs[d];
          if (isChainStep && prevDr === -dr && prevDc === -dc) continue;

          let vr = r + dr;
          let vc = c + dc;
          while (vr >= 0 && vr < size && vc >= 0 && vc < size) {
            const vIdx = vr * size + vc;
            const cell = board[vIdx];
            if (cell === EMPTY) {
              if (!canFlyBeforeVictim) break;
              vr += dr;
              vc += dc;
              continue;
            }
            // Hit a piece: must be opponent and not already captured
            if (cell * sign < 0 && !capturedSet.has(vIdx)) {
              const victim = cell;
              const victimIsKing = isKing(victim);
              const nextKingCapCount = kingCapCount + (victimIsKing ? 1 : 0);
              const nextFirstKingCapIdx =
                firstKingCapIdx === -1 && victimIsKing
                  ? captures.length
                  : firstKingCapIdx;

              // Determine valid landing squares behind victim
              let lr = vr + dr;
              let lc = vc + dc;
              const maxLandSteps = rule.kingMustLandDirectlyBehind ? 1 : size;
              let steps = 0;

              // First collect all valid landing squares along this ray
              const landings: number[] = [];
              while (
                steps < maxLandSteps &&
                lr >= 0 &&
                lr < size &&
                lc >= 0 &&
                lc < size
              ) {
                const lIdx = lr * size + lc;
                if (board[lIdx] !== EMPTY) break;
                landings.push(lIdx);
                lr += dr;
                lc += dc;
                steps++;
              }

              if (landings.length > 0) {
                foundContinuation = true;
                capturedSet.add(vIdx);
                captures.push(vIdx);
                if (rule.removeCapturedDuringJump) {
                  board[vIdx] = EMPTY;
                }

                // If flying king can land anywhere behind victim, check which landings allow continuation
                let anyLandingContinues = false;
                const stoppingLandings: number[] = [];

                for (let li = 0; li < landings.length; li++) {
                  const lIdx = landings[li];
                  const landR = Math.floor(lIdx / size);
                  const landC = lIdx % size;
                  path.push(lIdx);

                  const deeper = dfs(
                    landR,
                    landC,
                    true,
                    hasPromoted,
                    dr,
                    dc,
                    nextKingCapCount,
                    nextFirstKingCapIdx
                  );

                  if (deeper) {
                    anyLandingContinues = true;
                  }

                  if (!rule.forcedCapture) {
                    rawCaptures.push({
                      move: {
                        from: sq,
                        to: lIdx,
                        path: path.slice(),
                        captures: captures.slice(),
                        promotes: hasPromoted,
                      },
                      kingCaptures: nextKingCapCount,
                      firstKingCapIdx: nextFirstKingCapIdx,
                      starterIsKing,
                    });
                  } else if (!deeper) {
                    stoppingLandings.push(lIdx);
                  }

                  path.pop();
                }

                if (rule.forcedCapture && !anyLandingContinues) {
                  for (let li = 0; li < stoppingLandings.length; li++) {
                    const lIdx = stoppingLandings[li];
                    rawCaptures.push({
                      move: {
                        from: sq,
                        to: lIdx,
                        path: [...path, lIdx],
                        captures: captures.slice(),
                        promotes: hasPromoted,
                      },
                      kingCaptures: nextKingCapCount,
                      firstKingCapIdx: nextFirstKingCapIdx,
                      starterIsKing,
                    });
                  }
                }

                if (rule.removeCapturedDuringJump) {
                  board[vIdx] = victim;
                }
                captures.pop();
                capturedSet.delete(vIdx);
              }
            }
            // Cannot slide past any piece
            break;
          }
        }
      }

      return foundContinuation;
    };

    dfs(startRow, startCol, starterIsKing, false, 0, 0, 0, -1);
    board[sq] = piece;
  }

  if (rawCaptures.length === 0) return [];

  if (!rule.forcedCapture) {
    return rawCaptures.map((c) => c.move);
  }

  let filtered = rawCaptures;

  if (rule.maxCapture) {
    let maxCaps = 0;
    for (let i = 0; i < filtered.length; i++) {
      if (filtered[i].move.captures.length > maxCaps) {
        maxCaps = filtered[i].move.captures.length;
      }
    }
    filtered = filtered.filter((c) => c.move.captures.length === maxCaps);
  }

  if (rule.maxCaptureKingPriority) {
    // Italian Dama tie-breakers:
    // 1. King capturing over Man capturing
    const anyKingStarter = filtered.some((c) => c.starterIsKing);
    if (anyKingStarter) {
      filtered = filtered.filter((c) => c.starterIsKing);
    }
    // 2. Maximum number of kings captured
    let maxKings = 0;
    for (let i = 0; i < filtered.length; i++) {
      if (filtered[i].kingCaptures > maxKings) {
        maxKings = filtered[i].kingCaptures;
      }
    }
    filtered = filtered.filter((c) => c.kingCaptures === maxKings);
    // 3. Earliest king captured
    if (maxKings > 0) {
      let earliest = Infinity;
      for (let i = 0; i < filtered.length; i++) {
        if (
          filtered[i].firstKingCapIdx !== -1 &&
          filtered[i].firstKingCapIdx < earliest
        ) {
          earliest = filtered[i].firstKingCapIdx;
        }
      }
      filtered = filtered.filter((c) => c.firstKingCapIdx === earliest);
    }
  }

  return filtered.map((c) => c.move);
}

export function generateQuietMoves(
  board: Int8Array,
  turn: Color,
  rule: RuleConfig
): Move[] {
  const size = rule.boardSize;
  const sign = colorToSign(turn);
  const allDirs = rule.orthogonal ? ORTHO_DIRS : DIAG_DIRS;
  const manQuietDirs = getManQuietDirs(sign, rule);
  const moves: Move[] = [];

  for (let sq = 0; sq < size * size; sq++) {
    const piece = board[sq];
    if (piece === 0 || piece * sign <= 0) continue;

    const r = Math.floor(sq / size);
    const c = sq % size;

    if (!isKing(piece)) {
      for (let d = 0; d < manQuietDirs.length; d++) {
        const [dr, dc] = manQuietDirs[d];
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        const nIdx = nr * size + nc;
        if (board[nIdx] === EMPTY) {
          moves.push({
            from: sq,
            to: nIdx,
            path: [sq, nIdx],
            captures: [],
            promotes: isPromotionRow(nr, sign, size),
          });
        }
      }
    } else if (!rule.flyingKing) {
      for (let d = 0; d < allDirs.length; d++) {
        const [dr, dc] = allDirs[d];
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        const nIdx = nr * size + nc;
        if (board[nIdx] === EMPTY) {
          moves.push({
            from: sq,
            to: nIdx,
            path: [sq, nIdx],
            captures: [],
            promotes: false,
          });
        }
      }
    } else {
      for (let d = 0; d < allDirs.length; d++) {
        const [dr, dc] = allDirs[d];
        let nr = r + dr;
        let nc = c + dc;
        while (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          const nIdx = nr * size + nc;
          if (board[nIdx] !== EMPTY) break;
          moves.push({
            from: sq,
            to: nIdx,
            path: [sq, nIdx],
            captures: [],
            promotes: false,
          });
          nr += dr;
          nc += dc;
        }
      }
    }
  }

  return moves;
}

export function generateLegalMoves(
  board: Int8Array,
  turn: Color,
  rule: RuleConfig
): Move[] {
  const captures = generateCaptureMoves(board, turn, rule);
  if (rule.forcedCapture) {
    if (captures.length > 0) return captures;
    return generateQuietMoves(board, turn, rule);
  }
  const quiet = generateQuietMoves(board, turn, rule);
  return captures.concat(quiet);
}

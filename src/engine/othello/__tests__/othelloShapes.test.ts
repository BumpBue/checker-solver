import { describe, expect, it } from 'vitest';
import {
  applyOthelloMove,
  ApplyOthelloMoveResult,
  bitboardToInt8Array,
  createInitialOthelloBoard,
  formatOthelloSquare,
  getDiscCounts,
  getFlippedSquares,
  getLegalMoves,
  getPlayableCount,
  int8ArrayToBitboard,
  isOthelloGameOver,
  isSquarePlayable,
  parseOthelloSquare,
  setSquarePlayable,
} from '../bitboard';
import { getBoardGeometry } from '../geometry';
import { searchOthello } from '../search';
import {
  createOthelloShapeBoard,
  detectOthelloShapeId,
  OTHELLO_SHAPE_ORDER,
  OTHELLO_SHAPE_PRESETS,
} from '../shapes';
import { OthelloBitboard, OthelloColor } from '../types';
import {
  createInitialOthelloState,
  othelloReducer,
} from '@/lib/othelloState';
import {
  deserializeOthelloStateFromSearchParams,
  serializeOthelloStateToQuery,
} from '@/lib/share';

const sq = (n: string) => parseOthelloSquare(n)!;

function diffFor(bb: OthelloBitboard, side: OthelloColor): number {
  const c = getDiscCounts(bb);
  return side === 'black' ? c.black - c.white : c.white - c.black;
}

// Independent brute-force minimax (mask-aware via bitboard helpers)
function bruteForceExact(
  bb: OthelloBitboard,
  turn: OthelloColor,
  passedPrev = false
): number {
  const moves = getLegalMoves(bb, turn);
  if (moves.length === 0) {
    if (passedPrev) return diffFor(bb, turn);
    const opp: OthelloColor = turn === 'black' ? 'white' : 'black';
    if (getLegalMoves(bb, opp).length === 0) return diffFor(bb, turn);
    return -bruteForceExact(bb, opp, true);
  }
  let best = -100;
  for (const m of moves) {
    const applied = applyOthelloMove(bb, turn, m)!;
    const val = applied.gameOver
      ? diffFor(applied.board, turn)
      : applied.nextTurn === turn
      ? bruteForceExact(applied.board, turn, false)
      : -bruteForceExact(applied.board, applied.nextTurn, false);
    if (val > best) best = val;
  }
  return best;
}

function rootExact(bb: OthelloBitboard, turn: OthelloColor, m: number): number {
  const applied = applyOthelloMove(bb, turn, m)!;
  if (applied.gameOver) return diffFor(applied.board, turn);
  return applied.nextTurn === turn
    ? bruteForceExact(applied.board, turn, false)
    : -bruteForceExact(applied.board, applied.nextTurn, false);
}

describe('Othello Shape Presets & 64-bit Playable Mask', () => {
  it('builds all 5 presets with exact playable counts and legal Black opening moves', () => {
    const expected: Record<string, number> = {
      standard: 64,
      cross: 48,
      octagon: 52,
      mini6: 36,
      donut: 60,
    };
    for (const id of OTHELLO_SHAPE_ORDER) {
      const bb = createOthelloShapeBoard(id);
      expect(getPlayableCount(bb)).toBe(expected[id]);
      expect(OTHELLO_SHAPE_PRESETS[id].playableCount).toBe(expected[id]);
      expect(getLegalMoves(bb, 'black').length).toBeGreaterThanOrEqual(1);
      expect(isOthelloGameOver(bb)).toBe(false);
      expect(detectOthelloShapeId(bb.playableLo!, bb.playableHi!)).toBe(id);

      const counts = getDiscCounts(bb);
      expect(counts.black + counts.white + counts.empty).toBe(expected[id]);
    }
  });

  it('keeps the standard preset identical to the classic initial board', () => {
    const std = createOthelloShapeBoard('standard');
    const classic = createInitialOthelloBoard();
    expect(std).toEqual(classic);
  });

  it('detects 8 True Corners on Cross 48 and Octagon 52, 4 on Standard and Mini 6x6', () => {
    const cornerNames = (id: 'standard' | 'cross' | 'octagon' | 'mini6') => {
      const p = OTHELLO_SHAPE_PRESETS[id];
      const geom = getBoardGeometry(p.playableLo, p.playableHi);
      return Array.from(geom.cornerSquares).map(formatOthelloSquare).sort();
    };

    expect(cornerNames('standard')).toEqual(['A1', 'A8', 'H1', 'H8']);
    expect(cornerNames('mini6')).toEqual(['B2', 'B7', 'G2', 'G7']);
    const eight = ['A3', 'A6', 'C1', 'C8', 'F1', 'F8', 'H3', 'H6'];
    expect(cornerNames('cross')).toEqual(eight);
    expect(cornerNames('octagon')).toEqual(eight);
  });

  it('classifies dynamic C/X danger squares only when they can feed their True Corner', () => {
    const geom = getBoardGeometry();
    const a1Idx = Array.from(geom.cornerSquares).indexOf(sq('A1'));
    const bit = (n: number) => (n < 32 ? 1 << n : 0);
    expect(geom.xDangerLo[a1Idx] & bit(sq('B2'))).not.toBe(0);
    expect(geom.cDangerLo[a1Idx] & bit(sq('B1'))).not.toBe(0);
    expect(geom.cDangerLo[a1Idx] & bit(sq('A2'))).not.toBe(0);
  });

  it('never lands on or flips through Void squares (Donut center hole & Cross cut corners)', () => {
    // Donut: White C4, Black F4 with D4/E4 void -> placing at B4 must NOT bracket across the hole
    const donut = OTHELLO_SHAPE_PRESETS.donut;
    const arr = new Int8Array(64);
    arr[sq('C4')] = -1;
    arr[sq('F4')] = 1;
    const dBoard = int8ArrayToBitboard(arr, donut.playableLo, donut.playableHi);
    expect(getLegalMoves(dBoard, 'black')).toEqual([]);
    expect(getFlippedSquares(dBoard, 'black', sq('B4'))).toEqual([]);
    expect(applyOthelloMove(dBoard, 'black', sq('B4'))).toBeNull();
    expect(isSquarePlayable(dBoard, sq('D4'))).toBe(false);

    // Cross: White C1, Black D1, B1 void -> Black can never play the void B1
    const cross = OTHELLO_SHAPE_PRESETS.cross;
    const arr2 = new Int8Array(64);
    arr2[sq('C1')] = -1;
    arr2[sq('D1')] = 1;
    const cBoard = int8ArrayToBitboard(arr2, cross.playableLo, cross.playableHi);
    const blackMoves = getLegalMoves(cBoard, 'black');
    expect(blackMoves).not.toContain(sq('B1'));
    expect(applyOthelloMove(cBoard, 'black', sq('B1'))).toBeNull();
    // White can still legally capture eastwards at E1
    expect(getLegalMoves(cBoard, 'white')).toContain(sq('E1'));

    // Exhaustively: no legal move on any preset ever targets a void square
    for (const id of OTHELLO_SHAPE_ORDER) {
      let bb: OthelloBitboard = createOthelloShapeBoard(id);
      let turn: OthelloColor = 'black';
      for (let ply = 0; ply < 20; ply++) {
        const moves = getLegalMoves(bb, turn);
        for (const m of moves) expect(isSquarePlayable(bb, m)).toBe(true);
        if (moves.length === 0) break;
        const res: ApplyOthelloMoveResult = applyOthelloMove(bb, turn, moves[ply % moves.length])!;
        for (const f of res.flippedSquares) {
          expect(isSquarePlayable(bb, f)).toBe(true);
        }
        if (res.gameOver) break;
        bb = res.board;
        turn = res.nextTurn;
      }
    }
  });

  it('setSquarePlayable clears discs on newly voided squares and restores playability', () => {
    let bb = createInitialOthelloBoard();
    bb = setSquarePlayable(bb, sq('D4'), false);
    expect(isSquarePlayable(bb, sq('D4'))).toBe(false);
    expect(getDiscCounts(bb)).toEqual({ black: 2, white: 1, empty: 60 });
    bb = setSquarePlayable(bb, sq('D4'), true);
    expect(getDiscCounts(bb)).toEqual({ black: 2, white: 1, empty: 61 });
  });
});

describe('Mask-Preserving Symmetry, Exact Endgame & TT Isolation', () => {
  it('Cross 48 move-1 returns identical scores across all 4 symmetric opening moves', () => {
    const cross = createOthelloShapeBoard('cross');
    const geom = getBoardGeometry(cross.playableLo, cross.playableHi);
    expect(geom.validSymmetries.length).toBe(8);

    const result = searchOthello(cross, 'black', {
      preset: 'fast',
      maxDepth: 6,
      maxTimeMs: 1500,
    });
    expect(result.isBook).toBeFalsy();
    expect(result.moveScores.length).toBe(4);
    const first = result.moveScores[0].score;
    for (const ms of result.moveScores) expect(ms.score).toBe(first);
  });

  it('asymmetric Custom masks never falsely equate mirror-image moves', () => {
    // Playable row 1 = A1..G1 only (H1 void). Discs are mirror-symmetric (C1/F1 White, D1/E1 Black),
    // but the mask is NOT: G1 leads to a win (+6) while B1 leads to a loss (-6).
    const playableLo = 0x7f;
    const playableHi = 0;
    const geom = getBoardGeometry(playableLo, playableHi);
    expect(Array.from(geom.validSymmetries)).toEqual([0]);

    const arr = new Int8Array(64);
    arr[sq('C1')] = -1;
    arr[sq('F1')] = -1;
    arr[sq('D1')] = 1;
    arr[sq('E1')] = 1;
    const bb = int8ArrayToBitboard(arr, playableLo, playableHi);
    expect(getDiscCounts(bb).empty).toBe(3);

    const result = searchOthello(bb, 'black', { preset: 'fast' });
    expect(result.isExact).toBe(true);
    const byName = Object.fromEntries(
      result.moveScores.map((m) => [formatOthelloSquare(m.square), m.score])
    );
    expect(byName.B1).toBe(rootExact(bb, 'black', sq('B1')));
    expect(byName.G1).toBe(rootExact(bb, 'black', sq('G1')));
    expect(byName.B1).toBe(-6);
    expect(byName.G1).toBe(6);
    expect(result.bestMove).toBe(sq('G1'));
  });

  it('exact endgame on irregular Cross / Mini boards matches brute-force minimax for every root move', () => {
    const shapes: Array<'cross' | 'mini6' | 'donut'> = ['cross', 'mini6', 'donut'];
    for (const id of shapes) {
      let seed = 12345 + id.length * 977;
      const rand = () => {
        seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
        return seed / 0x100000000;
      };

      let bb: OthelloBitboard = createOthelloShapeBoard(id);
      let turn: OthelloColor = 'black';
      let attempts = 0;
      while (getDiscCounts(bb).empty > 9 && attempts < 200) {
        attempts++;
        const moves = getLegalMoves(bb, turn);
        if (moves.length === 0) {
          bb = createOthelloShapeBoard(id);
          turn = 'black';
          continue;
        }
        const res: ApplyOthelloMoveResult = applyOthelloMove(bb, turn, moves[Math.floor(rand() * moves.length)])!;
        if (res.gameOver) {
          bb = createOthelloShapeBoard(id);
          turn = 'black';
          continue;
        }
        bb = res.board;
        turn = res.nextTurn;
      }

      expect(getDiscCounts(bb).empty).toBeLessThanOrEqual(9);
      const legal = getLegalMoves(bb, turn);
      expect(legal.length).toBeGreaterThan(0);

      const result = searchOthello(bb, turn, {
        preset: 'balanced',
        exactEndgameEmpty: 12,
        maxTimeMs: 4000,
      });
      expect(result.isExact).toBe(true);
      expect(result.evalScore).toBe(bruteForceExact(bb, turn));
      expect(result.moveScores.length).toBe(legal.length);
      for (const ms of result.moveScores) {
        expect(ms.score).toBe(rootExact(bb, turn, ms.square));
      }
    }
  });

  it('isolates TT entries across shapes (identical discs, different masks yield independent correct solves)', () => {
    const arr = new Int8Array(64);
    arr[sq('C1')] = -1;
    arr[sq('F1')] = -1;
    arr[sq('D1')] = 1;
    arr[sq('E1')] = 1;
    const full8 = int8ArrayToBitboard(arr, 0xff, 0);
    const cut7 = int8ArrayToBitboard(arr, 0x7f, 0);

    const r1 = searchOthello(full8, 'black', { preset: 'fast' });
    const r2 = searchOthello(cut7, 'black', { preset: 'fast' });
    expect(r1.evalScore).toBe(bruteForceExact(full8, 'black'));
    expect(r2.evalScore).toBe(bruteForceExact(cut7, 'black'));
  });

  it('skips the standard opening book on irregular shapes', () => {
    const mini = createOthelloShapeBoard('mini6');
    const res = searchOthello(mini, 'black', { preset: 'fast', maxDepth: 4 });
    expect(res.isBook).toBeFalsy();
  });
});

describe('Shape State Reducer & Share Link Mask Encoding', () => {
  it('SWITCH_SHAPE resets board, clears history, and bumps positionEpoch', () => {
    let state = createInitialOthelloState();
    state = othelloReducer(state, { type: 'EXECUTE_MOVE', square: sq('F5') });
    const epochBefore = state.positionEpoch;
    state = othelloReducer(state, { type: 'SWITCH_SHAPE', shapeId: 'cross' });
    expect(state.shapeId).toBe('cross');
    expect(state.history.length).toBe(1);
    expect(state.historyIdx).toBe(0);
    expect(state.turn).toBe('black');
    expect(state.positionEpoch).toBeGreaterThan(epochBefore);
    expect(getPlayableCount(state.board)).toBe(48);
  });

  it('auto-detects Custom shape after Setup void edits and preset when restored', () => {
    let state = createInitialOthelloState();
    const voided = setSquarePlayable(state.board, sq('A1'), false);
    state = othelloReducer(state, {
      type: 'APPLY_SETUP_BOARD',
      board: voided,
      recordHistory: true,
    });
    expect(state.shapeId).toBe('custom');

    const restored = setSquarePlayable(state.board, sq('A1'), true);
    state = othelloReducer(state, {
      type: 'APPLY_SETUP_BOARD',
      board: restored,
      recordHistory: true,
    });
    expect(state.shapeId).toBe('standard');

    // Undo restores the custom mask and its shapeId
    state = othelloReducer(state, { type: 'UNDO' });
    expect(state.shapeId).toBe('custom');
  });

  it('round-trips custom playable masks via m=<16-hex> and omits m for standard boards', () => {
    const std = createInitialOthelloBoard();
    expect(serializeOthelloStateToQuery(std, 'black')).not.toContain('m=');

    let custom = createOthelloShapeBoard('cross');
    custom = setSquarePlayable(custom, sq('H8'), true);
    custom = setSquarePlayable(custom, sq('C1'), false);
    const qs = serializeOthelloStateToQuery(custom, 'white');
    const params = new URLSearchParams(qs);
    expect(params.get('m')).toMatch(/^[0-9a-f]{16}$/);

    const back = deserializeOthelloStateFromSearchParams(`?${qs}`)!;
    expect(back).not.toBeNull();
    expect(back.turn).toBe('white');
    expect(back.board).toEqual(custom);

    // Backward compatibility: old links without m decode to standard full mask
    const legacy = deserializeOthelloStateFromSearchParams(
      `?${serializeOthelloStateToQuery(std, 'black')}`
    )!;
    expect(legacy.board).toEqual(std);

    // Malformed mask is rejected safely
    expect(
      deserializeOthelloStateFromSearchParams('?game=othello&b=' + '.'.repeat(64) + '&m=zz')
    ).toBeNull();
  });
});

describe('Swap Starting Discs (Mirrored Start W-B / B-W)', () => {
  it('sets D4=B, E4=W, D5=W, E5=B with exact 4 legal moves (E3, F4, C5, D6) on standard and cross when mirroredStart=true', () => {
    for (const shape of ['standard', 'cross'] as const) {
      const mirrored = createOthelloShapeBoard(shape, true);
      const arr = bitboardToInt8Array(mirrored);
      expect(arr[sq('D4')]).toBe(1);
      expect(arr[sq('E4')]).toBe(-1);
      expect(arr[sq('D5')]).toBe(-1);
      expect(arr[sq('E5')]).toBe(1);

      const legal = getLegalMoves(mirrored, 'black')
        .map(formatOthelloSquare)
        .sort();
      expect(legal).toEqual(['C5', 'D6', 'E3', 'F4']);
    }

    // Donut swaps Black/White ring discs cleanly and preserves 8 legal moves
    const donutMirrored = createOthelloShapeBoard('donut', true);
    expect(getDiscCounts(donutMirrored)).toEqual({ black: 4, white: 4, empty: 52 });
    expect(getLegalMoves(donutMirrored, 'black').length).toBe(8);
  });

  it('returns identical symmetric scores across all 4 mirrored opening moves on standard and cross', () => {
    for (const shape of ['standard', 'cross'] as const) {
      const mirrored = createOthelloShapeBoard(shape, true);
      const result = searchOthello(mirrored, 'black', {
        preset: 'fast',
        maxDepth: 6,
        maxTimeMs: 1500,
      });

      expect(result.moveScores.length).toBe(4);
      const moves = result.moveScores
        .map((m) => formatOthelloSquare(m.square))
        .sort();
      expect(moves).toEqual(['C5', 'D6', 'E3', 'F4']);

      const firstScore = result.moveScores[0].score;
      for (const ms of result.moveScores) {
        expect(ms.score).toBe(firstScore);
      }
      if (shape === 'standard') {
        expect(result.isBook).toBe(true);
      } else {
        expect(result.isBook).toBeFalsy();
      }
    }
  });

  it('TOGGLE_MIRRORED_START bumps positionEpoch and RESET_BOARD / SWITCH_SHAPE preserve mirroredStart', () => {
    let state = createInitialOthelloState();
    expect(state.mirroredStart).toBe(false);

    // Make a move first, then toggle mirrored start
    state = othelloReducer(state, { type: 'EXECUTE_MOVE', square: sq('F5') });
    state = othelloReducer(state, { type: 'SET_PV_PREVIEW', index: 0 });
    const epochBefore = state.positionEpoch;

    state = othelloReducer(state, { type: 'TOGGLE_MIRRORED_START' });
    expect(state.mirroredStart).toBe(true);
    expect(state.positionEpoch).toBeGreaterThan(epochBefore);
    expect(state.pvPreviewIndex).toBeNull();
    expect(state.history.length).toBe(1);
    expect(state.turn).toBe('black');
    expect(bitboardToInt8Array(state.board)[sq('D4')]).toBe(1);

    // Play a mirrored move (E3) then RESET_BOARD -> stays mirrored!
    state = othelloReducer(state, { type: 'EXECUTE_MOVE', square: sq('E3') });
    expect(state.history.length).toBe(2);
    state = othelloReducer(state, { type: 'RESET_BOARD' });
    expect(state.mirroredStart).toBe(true);
    expect(state.history.length).toBe(1);
    expect(bitboardToInt8Array(state.board)[sq('D4')]).toBe(1);
    expect(bitboardToInt8Array(state.board)[sq('E4')]).toBe(-1);

    // SWITCH_SHAPE to cross -> preserves mirroredStart!
    state = othelloReducer(state, { type: 'SWITCH_SHAPE', shapeId: 'cross' });
    expect(state.shapeId).toBe('cross');
    expect(state.mirroredStart).toBe(true);
    expect(bitboardToInt8Array(state.board)[sq('D4')]).toBe(1);
    expect(getLegalMoves(state.board, 'black').map(formatOthelloSquare).sort()).toEqual([
      'C5',
      'D6',
      'E3',
      'F4',
    ]);
  });
});

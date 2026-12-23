import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatEvalDisplay } from '@/components/EvalBar';
import { MATE_SCORE } from '@/engine/search';
import {
  advanceChain,
  createInitialChain,
  getMandatoryCaptureOrigins,
  getMidChainBoard,
  getTargetsForChain,
  isMidChainCapture,
} from '@/lib/multiJump';
import {
  createInitialSolverState,
  getEffectiveSearchResult,
  shouldAutoRunSolver,
  solverReducer,
} from '@/lib/solverState';
import { generateLegalMoves } from '../board';
import { getRulePreset } from '../rules';
import { BLACK_MAN, RED_KING, RED_MAN, SearchResult } from '../types';

const sq = (r: number, c: number, size = 8) => r * size + c;

function makeMockSearchResult(from: number, to: number, score = 240): SearchResult {
  const move = {
    from,
    to,
    path: [from, to],
    captures: [],
    promotes: false,
  };
  return {
    depth: 10,
    score,
    bestMove: move,
    topMoves: [{ move, score, pv: [move], notation: 'A1 - B2' }],
    pv: [move],
    nodes: 50000,
    nps: 250000,
    timeMs: 200,
  };
}

describe('Worker jobId Cancellation & State Synchronization', () => {
  it('Strictly discards stale Worker progress and result payloads after any move, rule switch, forced-capture toggle, side switch, or setup edit', () => {
    let state = createInitialSolverState('thai'); // Black moves first, mySide = 'black'
    const epoch1 = state.positionEpoch;

    // Start job #1
    state = solverReducer(state, {
      type: 'SEARCH_START',
      jobId: 1,
      epoch: epoch1,
    });
    expect(state.isSearching).toBe(true);
    expect(state.activeJobId).toBe(1);

    // Execute a board move BEFORE job #1 responds
    const legal = generateLegalMoves(state.board, state.turn, state.rule);
    state = solverReducer(state, {
      type: 'EXECUTE_MOVE',
      move: legal[0],
    });
    expect(state.positionEpoch).toBe(epoch1 + 1);
    expect(state.isSearching).toBe(false);
    expect(getEffectiveSearchResult(state)).toBeNull();

    // Late progress and completion arrive from stale job #1 -> MUST be discarded
    const stalePayload = makeMockSearchResult(legal[0].from, legal[0].to, 350);
    state = solverReducer(state, {
      type: 'SEARCH_PROGRESS',
      jobId: 1,
      epoch: epoch1,
      result: stalePayload,
    });
    expect(getEffectiveSearchResult(state)).toBeNull();

    state = solverReducer(state, {
      type: 'SEARCH_COMPLETE',
      jobId: 1,
      epoch: epoch1,
      result: stalePayload,
    });
    expect(getEffectiveSearchResult(state)).toBeNull();

    // Switch My Side to Red (now matching current turn 'red') and start job #2
    state = solverReducer(state, { type: 'SET_MY_SIDE', side: 'red' });
    const epoch2 = state.positionEpoch;
    state = solverReducer(state, {
      type: 'SEARCH_START',
      jobId: 2,
      epoch: epoch2,
    });

    // Valid response for job #2 arrives -> accepted
    const validPayload = makeMockSearchResult(40, 33, 180);
    state = solverReducer(state, {
      type: 'SEARCH_COMPLETE',
      jobId: 2,
      epoch: epoch2,
      result: validPayload,
    });
    expect(getEffectiveSearchResult(state)).toEqual(validPayload);

    // Toggling Forced Capture immediately invalidates the displayed searchResult
    state = solverReducer(state, { type: 'TOGGLE_FORCED_CAPTURE' });
    expect(state.rule.forcedCapture).toBe(false);
    expect(getEffectiveSearchResult(state)).toBeNull();

    // Entering Setup Mode and painting a square invalidates any in-flight job
    const epoch3 = state.positionEpoch;
    state = solverReducer(state, { type: 'SEARCH_START', jobId: 3, epoch: epoch3 });
    state = solverReducer(state, { type: 'TOGGLE_SETUP_MODE', enabled: true });
    state = solverReducer(state, {
      type: 'SEARCH_COMPLETE',
      jobId: 3,
      epoch: epoch3,
      result: validPayload,
    });
    expect(getEffectiveSearchResult(state)).toBeNull();
  });

  it('Atomically resets board, selection, PV preview, history, and Worker state on 8x8 <-> 10x10 switching', () => {
    let state = createInitialSolverState('thai');
    expect(state.board.length).toBe(64);

    // Populate active selection, search result, PV preview, and move history on 8x8
    const epoch = state.positionEpoch;
    state = solverReducer(state, { type: 'SEARCH_START', jobId: 10, epoch });
    state = solverReducer(state, {
      type: 'SEARCH_COMPLETE',
      jobId: 10,
      epoch,
      result: makeMockSearchResult(9, 18, 120),
    });
    state = solverReducer(state, {
      type: 'SET_CHAIN_STATE',
      chainState: createInitialChain(9),
    });
    state = solverReducer(state, { type: 'SET_PV_PREVIEW', index: 0 });
    expect(state.pvPreviewIndex).toBe(0);

    // Switch to International 10x10 (Red moves first -> mySide auto-syncs to 'red')
    state = solverReducer(state, {
      type: 'SWITCH_PRESET',
      presetId: 'international',
    });
    expect(state.rule.boardSize).toBe(10);
    expect(state.board.length).toBe(100);
    expect(state.turn).toBe('red');
    expect(state.mySide).toBe('red');
    expect(shouldAutoRunSolver(state, true)).toBe(true);
    expect(state.chainState).toBeNull();
    expect(state.pvPreviewIndex).toBeNull();
    expect(state.history.length).toBe(1);
    expect(state.historyIdx).toBe(0);
    expect(getEffectiveSearchResult(state)).toBeNull();

    // Switch back to Thai 8x8 (Black moves first -> mySide auto-syncs back to 'black')
    const backToThai = solverReducer(state, {
      type: 'SWITCH_PRESET',
      presetId: 'thai',
    });
    expect(backToThai.rule.boardSize).toBe(8);
    expect(backToThai.turn).toBe('black');
    expect(backToThai.mySide).toBe('black');
    expect(shouldAutoRunSolver(backToThai, true)).toBe(true);

    // Custom Rules switch from 10x10 (startingRows: 4) back to 8x8 safely clamps startingRows
    state = solverReducer(state, {
      type: 'APPLY_CUSTOM_RULES',
      rule: {
        ...state.rule,
        id: 'custom',
        boardSize: 8,
        startingRows: 4,
      },
    });
    expect(state.rule.boardSize).toBe(8);
    expect(state.rule.startingRows).toBe(3);
    expect(state.board.length).toBe(64);
    const legal8x8 = generateLegalMoves(state.board, state.turn, state.rule);
    expect(legal8x8.length).toBeGreaterThan(0);
  });

  it('Synchronizes My Side / Opponent Manual workflow across moves, side switches, Undo, and Redo', () => {
    let state = createInitialSolverState('thai'); // turn = 'black', mySide = 'black'
    expect(shouldAutoRunSolver(state, true)).toBe(true);

    // Play Black's move -> now Red's turn (Opponent manual turn)
    const moves = generateLegalMoves(state.board, state.turn, state.rule);
    state = solverReducer(state, { type: 'EXECUTE_MOVE', move: moves[0] });
    expect(state.turn).toBe('red');
    expect(shouldAutoRunSolver(state, true)).toBe(false);

    // Switch My Side mid-game to Red -> immediately activates Solver
    state = solverReducer(state, { type: 'SET_MY_SIDE', side: 'red' });
    expect(shouldAutoRunSolver(state, true)).toBe(true);

    // Undo back to Black's turn -> since My Side is now Red, Black is Opponent so Solver pauses
    state = solverReducer(state, { type: 'UNDO' });
    expect(state.turn).toBe('black');
    expect(shouldAutoRunSolver(state, true)).toBe(false);

    // Redo back to Red's turn -> Solver re-activates
    state = solverReducer(state, { type: 'REDO' });
    expect(state.turn).toBe('red');
    expect(shouldAutoRunSolver(state, true)).toBe(true);
  });
});

describe('Multi-Jump Chain Capture Integrity & Edge Cases', () => {
  it('Thai King multi-jump: steps cleanly through adjacent landings, suppresses premature AI search mid-chain, and supports direct shortcut', () => {
    const thai = getRulePreset('thai');
    const board = new Int8Array(64);
    board[sq(7, 0)] = RED_KING;
    board[sq(5, 2)] = BLACK_MAN; // Jump #1 (flying approach): lands at (4,3)
    board[sq(3, 4)] = BLACK_MAN; // Jump #2 (adjacent to landing square (4,3)): lands at (2,5)

    const legal = generateLegalMoves(board, 'red', thai);
    expect(legal.length).toBe(1);
    expect(legal[0].path).toEqual([sq(7, 0), sq(4, 3), sq(2, 5)]);

    const mandatory = getMandatoryCaptureOrigins(legal, thai);
    expect(mandatory.has(sq(7, 0))).toBe(true);

    const initChain = createInitialChain(sq(7, 0));
    const targets1 = getTargetsForChain(legal, initChain);
    expect(targets1.nextStepTargets.has(sq(4, 3))).toBe(true);
    expect(targets1.shortcutTargets.has(sq(2, 5))).toBe(true);

    // Step 1: move (7,0) -> (4,3) (mid-chain)
    const step1 = advanceChain(board, 'red', thai, legal, initChain, sq(4, 3));
    expect(step1.status).toBe('advanced');
    if (step1.status !== 'advanced') throw new Error('Expected advanced');

    expect(isMidChainCapture(step1.chainState)).toBe(true);

    // Verify Solver auto-run is strictly suppressed mid-chain
    let solverState = createInitialSolverState('thai');
    solverState = {
      ...solverState,
      board,
      turn: 'red',
      mySide: 'red',
      chainState: step1.chainState,
    };
    expect(shouldAutoRunSolver(solverState, true)).toBe(false);

    // Step 2: move (4,3) -> (2,5) completes the chain
    const step2 = advanceChain(
      board,
      'red',
      thai,
      legal,
      step1.chainState,
      sq(2, 5)
    );
    expect(step2.status).toBe('completed');
    if (step2.status === 'completed') {
      expect(step2.move.path).toEqual([sq(7, 0), sq(4, 3), sq(2, 5)]);
    }
  });

  it('Russian Checkers: flying king cannot dodge mandatory continuation by choosing a dead landing square along the jump ray', () => {
    const russian = getRulePreset('russian');
    const board = new Int8Array(64);
    // Red King at (7,0) jumps Black at (5,2). Empty squares behind (5,2) are (4,3), (3,4), (2,5), (1,6), (0,7).
    // Place another Black Man at (2,3): ONLY landing at (3,4) (or (1,2) from other side) allows jumping (2,3) -> (1,2)/(0,1)!
    board[sq(7, 0)] = RED_KING;
    board[sq(5, 2)] = BLACK_MAN;
    board[sq(2, 3)] = BLACK_MAN;

    const legal = generateLegalMoves(board, 'red', russian);
    // Every legal move MUST capture BOTH pieces via (3,4); stopping at (4,3) or (2,5) after 1 capture is illegal!
    expect(legal.length).toBeGreaterThan(0);
    for (const m of legal) {
      expect(m.captures.length).toBe(2);
      expect(m.path[1]).toBe(sq(3, 4));
    }
  });

  it('Russian mid-jump promotion & Turkish immediate removal project accurately on mid-chain board', () => {
    const russian = getRulePreset('russian');
    const board = new Int8Array(64);
    board[sq(2, 1)] = RED_MAN;
    board[sq(1, 2)] = BLACK_MAN;
    board[sq(2, 5)] = BLACK_MAN;

    const legal = generateLegalMoves(board, 'red', russian);
    const chain0 = createInitialChain(sq(2, 1));
    const step1 = advanceChain(board, 'red', russian, legal, chain0, sq(0, 3));
    expect(step1.status).toBe('advanced');
    if (step1.status === 'advanced') {
      expect(step1.chainState.promotedMidChain).toBe(true);
      const mid = getMidChainBoard(board, 'red', russian, step1.chainState);
      expect(mid.board[sq(0, 3)]).toBe(RED_KING);
      expect(mid.pendingCaptures).toEqual([sq(1, 2)]);
    }

    const turkish = getRulePreset('turkish');
    const tBoard = new Int8Array(64);
    tBoard[sq(4, 1)] = RED_MAN;
    tBoard[sq(4, 2)] = BLACK_MAN;
    tBoard[sq(3, 3)] = BLACK_MAN;
    const tLegal = generateLegalMoves(tBoard, 'red', turkish);
    const tStep1 = advanceChain(
      tBoard,
      'red',
      turkish,
      tLegal,
      createInitialChain(sq(4, 1)),
      sq(4, 3)
    );
    expect(tStep1.status).toBe('advanced');
    if (tStep1.status === 'advanced') {
      const tMid = getMidChainBoard(tBoard, 'red', turkish, tStep1.chainState);
      // Turkish removes captured pieces immediately mid-jump
      expect(tMid.board[sq(4, 2)]).toBe(0);
      expect(tMid.pendingCaptures).toEqual([]);
    }
  });

  it('Non-Forced Capture (thai_free): allows either finishing mid-chain or continuing multi-jump', () => {
    const thaiFree = getRulePreset('thai_free');
    const board = new Int8Array(64);
    board[sq(6, 1)] = RED_MAN;
    board[sq(5, 2)] = BLACK_MAN;
    board[sq(3, 2)] = BLACK_MAN;

    const legal = generateLegalMoves(board, 'red', thaiFree);
    const step1 = advanceChain(
      board,
      'red',
      thaiFree,
      legal,
      createInitialChain(sq(6, 1)),
      sq(4, 3)
    );
    expect(step1.status).toBe('advanced');
    if (step1.status !== 'advanced') throw new Error('Expected advanced');

    const targets = getTargetsForChain(legal, step1.chainState);
    expect(targets.canStopHereMove).not.toBeNull();
    expect(targets.canStopHereMove?.captures.length).toBe(1);
    expect(targets.nextStepTargets.has(sq(2, 1))).toBe(true);

    // Tapping current square (4,3) finishes the 1-jump
    const stopNow = advanceChain(
      board,
      'red',
      thaiFree,
      legal,
      step1.chainState,
      sq(4, 3)
    );
    expect(stopNow.status).toBe('completed');
    if (stopNow.status === 'completed') {
      expect(stopNow.move.to).toBe(sq(4, 3));
    }
  });
});

describe('Evaluation Formatting & Zero-Emoji Codebase Policy', () => {
  it('Formats live advantage, winning distance (M3), and equal (=) cleanly', () => {
    expect(formatEvalDisplay(null, 'red').label).toBe('=');
    expect(formatEvalDisplay(3, 'red').label).toBe('=');
    expect(formatEvalDisplay(240, 'red').label).toBe('+2.4');
    expect(formatEvalDisplay(240, 'black').label).toBe('-2.4');
    expect(formatEvalDisplay(MATE_SCORE - 5, 'red', 3).label).toBe('M3');
    expect(formatEvalDisplay(MATE_SCORE - 5, 'black', 3).label).toBe('M3');
  });

  it('Enforces zero emojis across the entire src/ codebase', () => {
    const emojiRegex = /\p{Extended_Pictographic}/u;
    const srcRoot = path.resolve(process.cwd(), 'src');

    const collectFiles = (dir: string): string[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const files: string[] = [];
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          files.push(...collectFiles(full));
        } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
          files.push(full);
        }
      }
      return files;
    };

    const allSrcFiles = collectFiles(srcRoot);
    expect(allSrcFiles.length).toBeGreaterThan(10);

    for (const file of allSrcFiles) {
      const content = fs.readFileSync(file, 'utf-8');
      expect(
        emojiRegex.test(content),
        `Found forbidden emoji character in ${path.relative(srcRoot, file)}`
      ).toBe(false);
    }
  });
});

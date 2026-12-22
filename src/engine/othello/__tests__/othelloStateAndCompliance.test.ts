import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createInitialOthelloBoard,
  parseOthelloSquare,
} from '../bitboard';
import { OthelloSearchResult } from '../types';
import {
  createInitialOthelloState,
  getEffectiveOthelloResult,
  othelloReducer,
} from '@/lib/othelloState';
import {
  deserializeOthelloStateFromSearchParams,
  serializeOthelloStateToQuery,
} from '@/lib/share';

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Othello State Reducer, JobId Staleness & Share Links', () => {
  it('blocks stale worker results with outdated jobId or positionEpoch', () => {
    let state = createInitialOthelloState();
    const epoch1 = state.positionEpoch;

    state = othelloReducer(state, {
      type: 'SEARCH_START',
      jobId: 1,
      epoch: epoch1,
    });
    expect(state.isSearching).toBe(true);
    expect(state.activeJobId).toBe(1);

    // User plays a move -> positionEpoch increments, activeJobId resets
    const f5 = parseOthelloSquare('F5')!;
    state = othelloReducer(state, { type: 'EXECUTE_MOVE', square: f5 });
    expect(state.positionEpoch).toBeGreaterThan(epoch1);
    expect(state.searchResult).toBeNull();

    // Stale worker response from jobId=1 / epoch1 arrives late
    const staleResult: OthelloSearchResult = {
      jobId: 1,
      depth: 8,
      nodes: 1000,
      nps: 50000,
      elapsedMs: 20,
      isExact: false,
      bestMove: f5,
      evalScore: 120,
      pv: [f5],
      moveScores: [{ square: f5, score: 120, isExact: false, isBest: true, pv: [f5] }],
    };

    const afterStale = othelloReducer(state, {
      type: 'SEARCH_COMPLETE',
      jobId: 1,
      epoch: epoch1,
      result: staleResult,
    });
    expect(afterStale.searchResult).toBeNull();
    expect(getEffectiveOthelloResult(afterStale)).toBeNull();

    // Start new job for new epoch (with opponent peek enabled)
    let state2 = othelloReducer(afterStale, { type: 'ENABLE_OPPONENT_PEEK' });
    state2 = othelloReducer(state2, {
      type: 'SEARCH_START',
      jobId: 2,
      epoch: state2.positionEpoch,
    });

    // Wrong jobId for current epoch is also ignored
    const afterWrongJob = othelloReducer(state2, {
      type: 'SEARCH_PROGRESS',
      jobId: 99,
      epoch: state2.positionEpoch,
      result: staleResult,
    });
    expect(afterWrongJob.searchResult).toBeNull();

    // Matching jobId & epoch succeeds
    const d6 = parseOthelloSquare('D6')!;
    const validResult: OthelloSearchResult = {
      ...staleResult,
      jobId: 2,
      bestMove: d6,
      pv: [d6],
      moveScores: [{ square: d6, score: 45, isExact: false, isBest: true, pv: [d6] }],
    };
    const afterValid = othelloReducer(state2, {
      type: 'SEARCH_COMPLETE',
      jobId: 2,
      epoch: state2.positionEpoch,
      result: validResult,
    });
    expect(afterValid.isSearching).toBe(false);
    expect(getEffectiveOthelloResult(afterValid)?.bestMove).toBe(d6);
  });

  it('handles undo and redo cleanly across moves', () => {
    let state = createInitialOthelloState();
    const f5 = parseOthelloSquare('F5')!;
    const d6 = parseOthelloSquare('D6')!;

    state = othelloReducer(state, { type: 'EXECUTE_MOVE', square: f5 });
    expect(state.turn).toBe('white');
    expect(state.historyIdx).toBe(1);

    state = othelloReducer(state, { type: 'EXECUTE_MOVE', square: d6 });
    expect(state.turn).toBe('black');
    expect(state.historyIdx).toBe(2);

    state = othelloReducer(state, { type: 'UNDO' });
    expect(state.turn).toBe('white');
    expect(state.historyIdx).toBe(1);

    state = othelloReducer(state, { type: 'REDO' });
    expect(state.turn).toBe('black');
    expect(state.historyIdx).toBe(2);
  });

  it('round-trips Othello share link serialization cleanly', () => {
    const bb = createInitialOthelloBoard();
    const qs = serializeOthelloStateToQuery(bb, 'white');
    expect(qs).toContain('game=othello');

    const restored = deserializeOthelloStateFromSearchParams(`?${qs}`);
    expect(restored).not.toBeNull();
    expect(restored!.turn).toBe('white');
    expect(restored!.board).toEqual(bb);
  });

  it('contains zero emojis anywhere across src/', () => {
    const srcRoot = path.resolve(process.cwd(), 'src');
    const files = walkFiles(srcRoot);
    const emojiRegex = /\p{Extended_Pictographic}/u;
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      if (emojiRegex.test(content)) {
        violations.push(path.relative(srcRoot, file));
      }
    }

    expect(violations).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import {
  applyOthelloMove,
  bitboardToInt8Array,
  createEmptyOthelloBoard,
  createInitialOthelloBoard,
  formatOthelloSquare,
  getDiscCounts,
  getFlippedSquares,
  getLegalMoves,
  int8ArrayToBitboard,
  isOthelloGameOver,
  parseOthelloSquare,
  setSquarePiece,
} from '../bitboard';
import { lookupOpeningBook } from '../book';
import { searchOthello } from '../search';
import { OthelloBitboard, OthelloColor } from '../types';

function boardFromAscii(rows: string[]): OthelloBitboard {
  const arr = new Int8Array(64);
  for (let r = 0; r < 8; r++) {
    const line = rows[r].replace(/\s+/g, '');
    for (let c = 0; c < 8; c++) {
      const ch = line[c];
      if (ch === 'B' || ch === 'X') arr[r * 8 + c] = 1;
      else if (ch === 'W' || ch === 'O') arr[r * 8 + c] = -1;
    }
  }
  return int8ArrayToBitboard(arr);
}

// Independent brute-force minimax for exact endgame verification
function bruteForceExact(
  bb: OthelloBitboard,
  turn: OthelloColor,
  passedPrev = false
): number {
  const moves = getLegalMoves(bb, turn);
  if (moves.length === 0) {
    const counts = getDiscCounts(bb);
    const diff = turn === 'black' ? counts.black - counts.white : counts.white - counts.black;
    if (passedPrev) return diff;
    const opp: OthelloColor = turn === 'black' ? 'white' : 'black';
    const oppMoves = getLegalMoves(bb, opp);
    if (oppMoves.length === 0) return diff;
    return -bruteForceExact(bb, opp, true);
  }
  let best = -100;
  for (const sq of moves) {
    const applied = applyOthelloMove(bb, turn, sq)!;
    // Note: applyOthelloMove already handles auto-PASS by keeping nextTurn === turn
    const val = applied.gameOver
      ? (() => {
          const c = getDiscCounts(applied.board);
          return turn === 'black' ? c.black - c.white : c.white - c.black;
        })()
      : applied.nextTurn === turn
      ? bruteForceExact(applied.board, turn, false)
      : -bruteForceExact(applied.board, applied.nextTurn, false);
    if (val > best) best = val;
  }
  return best;
}

describe('Othello Bitboard Rules & Move Generation', () => {
  it('initializes standard Othello position with D4=W, E4=B, D5=B, E5=W and 4 legal moves for Black', () => {
    const bb = createInitialOthelloBoard();
    const arr = bitboardToInt8Array(bb);

    expect(arr[parseOthelloSquare('D4')!]).toBe(-1);
    expect(arr[parseOthelloSquare('E4')!]).toBe(1);
    expect(arr[parseOthelloSquare('D5')!]).toBe(1);
    expect(arr[parseOthelloSquare('E5')!]).toBe(-1);

    const counts = getDiscCounts(bb);
    expect(counts).toEqual({ black: 2, white: 2, empty: 60 });

    const legal = getLegalMoves(bb, 'black').map(formatOthelloSquare).sort();
    expect(legal).toEqual(['C4', 'D3', 'E6', 'F5']);
  });

  it('flips discs accurately across all 8 directions including lo/hi 32-bit boundary without edge wrap', () => {
    // Center target D4 (sq 27) surrounded by White in all 8 directions, bracketed by Black 2 steps away
    const bb = boardFromAscii([
      '........',
      '.B.B.B..',
      '..WWW...',
      '.BW.WB..',
      '..WWW...',
      '.B.B.B..',
      '........',
      '........',
    ]);

    const d4 = parseOthelloSquare('D4')!;
    const legal = getLegalMoves(bb, 'black');
    expect(legal).toContain(d4);

    const flipped = getFlippedSquares(bb, 'black', d4).map(formatOthelloSquare).sort();
    expect(flipped).toEqual(['C3', 'C4', 'C5', 'D3', 'D5', 'E3', 'E4', 'E5']);

    const applied = applyOthelloMove(bb, 'black', d4)!;
    expect(applied).not.toBeNull();
    expect(applied.flippedSquares.length).toBe(8);
    expect(getDiscCounts(applied.board)).toEqual({ black: 17, white: 0, empty: 47 });
    expect(applied.gameOver).toBe(true);
  });

  it('never wraps horizontally across A-file / H-file edges', () => {
    // Row 1: H1=Black, Row 2: A2=White, B2=Empty -> Black at H1 must NOT bracket A2 across row wrap
    let bb = createEmptyOthelloBoard();
    bb = setSquarePiece(bb, parseOthelloSquare('H1')!, 1);
    bb = setSquarePiece(bb, parseOthelloSquare('A2')!, -1);

    const legal = getLegalMoves(bb, 'black');
    expect(legal).toEqual([]);
  });

  it('triggers automatic PASS when opponent has 0 legal moves but current player still has moves', () => {
    // Row 1: . . W W B . . .  -> Black plays B1, flipping C1 & D1 to Black.
    // Col H: H7=W, H8=B, H6=. -> White has 0 legal moves (H7 is on edge next to H8=B with nothing above),
    // while Black can still play H6 flipping H7!
    const pos = boardFromAscii([
      '..WWB...',
      '........',
      '........',
      '........',
      '........',
      '........',
      '.......W',
      '.......B',
    ]);

    const b1 = parseOthelloSquare('B1')!;
    const res = applyOthelloMove(pos, 'black', b1)!;
    expect(res).not.toBeNull();
    expect(res.gameOver).toBe(false);
    expect(res.passed).toBe(true);
    expect(res.nextTurn).toBe('black');
    expect(getLegalMoves(res.board, 'white')).toEqual([]);
    expect(getLegalMoves(res.board, 'black')).toContain(parseOthelloSquare('H6')!);
  });

  it('detects double-PASS game over accurately', () => {
    // Black and White separated by an empty row -> neither side can bracket any opponent disc
    const bb = boardFromAscii([
      'BBBBBBBB',
      'BBBBBBBB',
      '........',
      '........',
      '........',
      '........',
      'WWWWWWWW',
      'WWWWWWWW',
    ]);
    expect(isOthelloGameOver(bb)).toBe(true);
    expect(getLegalMoves(bb, 'black')).toEqual([]);
    expect(getLegalMoves(bb, 'white')).toEqual([]);
  });
});

describe('Othello Opening Book, Midgame Heatmap & Exact Endgame Solver', () => {
  it('resolves canonical opening book moves across all 4 symmetric first moves', () => {
    const init = createInitialOthelloBoard();
    const firstMoves = ['D3', 'C4', 'F5', 'E6'];
    for (const notation of firstMoves) {
      const sq = parseOthelloSquare(notation)!;
      const applied = applyOthelloMove(init, 'black', sq)!;
      // White to move after Black's opening move
      const bookSq = lookupOpeningBook(
        applied.board.whiteLo,
        applied.board.whiteHi,
        applied.board.blackLo,
        applied.board.blackHi
      );
      expect(bookSq).not.toBeNull();
      expect(getLegalMoves(applied.board, 'white')).toContain(bookSq!);
    }
  });

  it('evaluates every legal root move in midgame and returns sorted moveScores with exactly one isBest', () => {
    const init = createInitialOthelloBoard();
    const afterF5 = applyOthelloMove(init, 'black', parseOthelloSquare('F5')!)!;
    const legal = getLegalMoves(afterF5.board, 'white');

    const result = searchOthello(afterF5.board, 'white', {
      preset: 'fast',
      maxDepth: 6,
      maxTimeMs: 1000,
    });

    expect(result.bestMove).not.toBeNull();
    expect(legal).toContain(result.bestMove!);
    expect(result.moveScores.length).toBe(legal.length);
    expect(result.moveScores.filter((m) => m.isBest).length).toBe(1);
    expect(result.moveScores[0].square).toBe(result.bestMove);
    expect(result.pv.length).toBeGreaterThanOrEqual(1);
    expect(result.nodes).toBeGreaterThan(0);

    for (let i = 1; i < result.moveScores.length; i++) {
      expect(result.moveScores[i - 1].score).toBeGreaterThanOrEqual(
        result.moveScores[i].score
      );
    }
  });

  it('solves endgame positions with 100% exact disc-difference accuracy matching brute-force minimax', () => {
    // 7 empty squares endgame position with tactical choices & PASS possibilities
    const endgame = boardFromAscii([
      '..BWWWBB',
      '.BBWWBBB',
      'BBWWBBBB',
      'BWWWBBBB',
      'BWWWWBBB',
      'BBWWWBB.',
      '.BWWWWB.',
      'BBBBBB..',
    ]);

    const empty = getDiscCounts(endgame).empty;
    expect(empty).toBe(8);

    const expectedExact = bruteForceExact(endgame, 'black');
    const result = searchOthello(endgame, 'black', {
      preset: 'balanced',
      exactEndgameEmpty: 12,
      maxTimeMs: 3000,
    });

    expect(result.isExact).toBe(true);
    expect(result.evalScore).toBe(expectedExact);
    expect(result.moveScores.every((ms) => ms.isExact)).toBe(true);
    expect(result.moveScores.length).toBe(getLegalMoves(endgame, 'black').length);

    // Verify EVERY root move's exact score matches brute-force!
    for (const ms of result.moveScores) {
      const applied = applyOthelloMove(endgame, 'black', ms.square)!;
      const expectedChild = applied.gameOver
        ? (() => {
            const c = getDiscCounts(applied.board);
            return c.black - c.white;
          })()
        : applied.nextTurn === 'black'
        ? bruteForceExact(applied.board, 'black', false)
        : -bruteForceExact(applied.board, 'white', false);
      expect(ms.score).toBe(expectedChild);
    }
  });

  it('solves a forced-draw exact endgame accurately (score === 0)', () => {
    // 63 discs placed: 33 Black, 30 White, 1 empty square H8.
    // White plays H8 flipping G8 (Black) -> 32 Black vs 32 White (exact draw = 0).
    const drawBoard = boardFromAscii([
      'BBBBBBBB',
      'BBBBBBBB',
      'BBBBBBBB',
      'BBBBBBBB',
      'WWWWWWWW',
      'WWWWWWWW',
      'WWWWWWWW',
      'WWWWWWB.',
    ]);
    const expected = bruteForceExact(drawBoard, 'white');
    expect(expected).toBe(0);
    const result = searchOthello(drawBoard, 'white', {
      preset: 'fast',
      exactEndgameEmpty: 10,
    });
    expect(result.isExact).toBe(true);
    expect(result.evalScore).toBe(0);
  });

  it('assigns identical root scores across all 4 dihedral-symmetric opening moves (D3, C4, F5, E6)', () => {
    const init = createInitialOthelloBoard();
    const result = searchOthello(init, 'black', {
      preset: 'balanced',
      maxDepth: 8,
      maxTimeMs: 1500,
    });

    expect(result.moveScores.length).toBe(4);
    const firstScore = result.moveScores[0].score;
    for (const ms of result.moveScores) {
      expect(ms.score).toBe(firstScore);
    }
    expect(result.moveScores.filter((m) => m.isBest).length).toBe(1);
  });

  it('respects shouldStop abort signal immediately without crashing', () => {
    const bb = createInitialOthelloBoard();
    let calls = 0;
    const result = searchOthello(bb, 'black', {
      preset: 'deepest',
      shouldStop: () => ++calls > 1,
    });
    expect(result.moveScores.length).toBe(4);
    expect(result.bestMove).not.toBeNull();
  });
});

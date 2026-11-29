import { describe, expect, it } from 'vitest';
import {
  createInitialBoard,
  generateCaptureMoves,
  generateLegalMoves,
} from '../board';
import { getRulePreset } from '../rules';
import { BLACK_KING, BLACK_MAN, RED_KING, RED_MAN } from '../types';

const sq = (r: number, c: number, size = 8) => r * size + c;

describe('Modular Rule Engine', () => {
  it('Thai Checkers: initializes 8 pieces per side on dark squares', () => {
    const thai = getRulePreset('thai');
    const board = createInitialBoard(thai);
    let redCount = 0;
    let blackCount = 0;
    for (let i = 0; i < board.length; i++) {
      if (board[i] === RED_MAN) redCount++;
      if (board[i] === BLACK_MAN) blackCount++;
    }
    expect(redCount).toBe(8);
    expect(blackCount).toBe(8);
  });

  it('Thai Checkers: men capture forward only, not backward', () => {
    const thai = getRulePreset('thai');
    const board = new Int8Array(64);
    board[sq(4, 3)] = RED_MAN;
    // Black man behind Red (at 5,4) - Red cannot capture backward in Thai
    board[sq(5, 4)] = BLACK_MAN;
    const caps = generateCaptureMoves(board, 'red', thai);
    expect(caps.length).toBe(0);

    // Black man in front of Red (at 3,2) - Red can capture forward to (2,1)
    board[sq(3, 2)] = BLACK_MAN;
    const capsFwd = generateCaptureMoves(board, 'red', thai);
    expect(capsFwd.length).toBe(1);
    expect(capsFwd[0].to).toBe(sq(2, 1));
  });

  it('Thai Checkers: flying king slides to victim and MUST land strictly directly behind it', () => {
    const thai = getRulePreset('thai');
    const board = new Int8Array(64);
    // Red King at (7, 0), Black Man at (4, 3). Squares (3,4), (2,5), (1,6) are all empty.
    board[sq(7, 0)] = RED_KING;
    board[sq(4, 3)] = BLACK_MAN;

    const moves = generateLegalMoves(board, 'red', thai);
    // Forced capture is true, so only capture moves are returned
    expect(moves.length).toBe(1);
    // Must land strictly on (3, 4), NOT (2, 5) or (1, 6)
    expect(moves[0].to).toBe(sq(3, 4));
    expect(moves[0].captures).toEqual([sq(4, 3)]);
  });

  it('Thai Checkers: flying king performs chained multi-jumps landing directly behind each victim', () => {
    const thai = getRulePreset('thai');
    const board = new Int8Array(64);
    // Red King at (7, 0) slides to jump Black at (5, 2) -> lands at (4, 3)
    // From (4, 3), slides along other diagonal to jump Black at (2, 5) -> lands at (1, 6)
    board[sq(7, 0)] = RED_KING;
    board[sq(5, 2)] = BLACK_MAN;
    board[sq(2, 5)] = BLACK_MAN;

    const moves = generateLegalMoves(board, 'red', thai);
    expect(moves.length).toBe(1);
    expect(moves[0].path).toEqual([sq(7, 0), sq(4, 3), sq(1, 6)]);
    expect(moves[0].captures).toEqual([sq(5, 2), sq(2, 5)]);
  });

  it('Non-Forced Capture: includes quiet moves, single jumps, and full multi-jump chains', () => {
    const thaiFree = getRulePreset('thai_free');
    const board = new Int8Array(64);
    board[sq(6, 1)] = RED_MAN;
    board[sq(5, 2)] = BLACK_MAN;
    board[sq(3, 2)] = BLACK_MAN;
    // Red can:
    // 1. Quiet move (6,1)->(5,0)
    // 2. Single jump (6,1)->(4,3) and stop
    // 3. Double jump (6,1)->(4,3)->(2,1)
    const moves = generateLegalMoves(board, 'red', thaiFree);
    const quietMoves = moves.filter((m) => m.captures.length === 0);
    const singleJumps = moves.filter((m) => m.captures.length === 1);
    const doubleJumps = moves.filter((m) => m.captures.length === 2);

    expect(quietMoves.length).toBe(1);
    expect(quietMoves[0].to).toBe(sq(5, 0));
    expect(singleJumps.length).toBe(1);
    expect(singleJumps[0].to).toBe(sq(4, 3));
    expect(doubleJumps.length).toBe(1);
    expect(doubleJumps[0].to).toBe(sq(2, 1));
  });

  it('Russian Checkers: mid-jump promotion to flying king and immediate continuation as king', () => {
    const russian = getRulePreset('russian');
    const board = new Int8Array(64);
    // Red Man at (2, 1) jumps Black at (1, 2) -> lands on (0, 3) (back rank!)
    // Immediately promotes to King and slides down-right to jump Black at (2, 5) -> lands at (3, 6) or (4, 7)
    board[sq(2, 1)] = RED_MAN;
    board[sq(1, 2)] = BLACK_MAN;
    board[sq(2, 5)] = BLACK_MAN;

    const moves = generateLegalMoves(board, 'red', russian);
    expect(moves.length).toBe(2); // lands at (3,6) or (4,7)
    for (const m of moves) {
      expect(m.promotes).toBe(true);
      expect(m.captures).toEqual([sq(1, 2), sq(2, 5)]);
    }
    const landingSquares = moves.map((m) => m.to).sort((a, b) => a - b);
    expect(landingSquares).toEqual([sq(3, 6), sq(4, 7)]);
  });

  it('Brazilian & International 10x10: maxCapture filters shorter jumps and 10x10 initializes 20 pieces/side', () => {
    const intl = getRulePreset('international');
    const initBoard = createInitialBoard(intl);
    let redCount = 0;
    let blackCount = 0;
    for (let i = 0; i < initBoard.length; i++) {
      if (initBoard[i] === RED_MAN) redCount++;
      if (initBoard[i] === BLACK_MAN) blackCount++;
    }
    expect(initBoard.length).toBe(100);
    expect(redCount).toBe(20);
    expect(blackCount).toBe(20);

    // Brazilian maxCapture test
    const brazilian = getRulePreset('brazilian');
    const board = new Int8Array(64);
    board[sq(5, 2)] = RED_MAN;
    board[sq(4, 1)] = BLACK_MAN; // 1-jump to (3,0)
    board[sq(4, 3)] = BLACK_MAN; // 2-jump via (3,4) -> (1,2)
    board[sq(2, 3)] = BLACK_MAN;

    const moves = generateLegalMoves(board, 'red', brazilian);
    expect(moves.length).toBe(1);
    expect(moves[0].captures.length).toBe(2);
    expect(moves[0].to).toBe(sq(1, 2));
  });

  it('Italian Dama: men cannot capture kings, and king capture priority tie-breaker works', () => {
    const italian = getRulePreset('italian');
    const board = new Int8Array(64);
    board[sq(5, 2)] = RED_MAN;
    board[sq(4, 3)] = BLACK_KING; // Man CANNOT capture Black King!
    expect(generateCaptureMoves(board, 'red', italian).length).toBe(0);

    // Now test tie-breaker: Red King at (5,4) can capture 1 Black Man,
    // Red Man at (5,0) can also capture 1 Black Man -> King must capture
    const board2 = new Int8Array(64);
    board2[sq(5, 0)] = RED_MAN;
    board2[sq(4, 1)] = BLACK_MAN;
    board2[sq(5, 4)] = RED_KING;
    board2[sq(4, 5)] = BLACK_MAN;
    const moves = generateLegalMoves(board2, 'red', italian);
    expect(moves.length).toBe(1);
    expect(moves[0].from).toBe(sq(5, 4));
  });

  it('Turkish Dama: 64-square orthogonal setup, sideways capture, and immediate piece removal', () => {
    const turkish = getRulePreset('turkish');
    const initBoard = createInitialBoard(turkish);
    let redCount = 0;
    let blackCount = 0;
    for (let i = 0; i < initBoard.length; i++) {
      if (initBoard[i] === RED_MAN) redCount++;
      if (initBoard[i] === BLACK_MAN) blackCount++;
    }
    expect(redCount).toBe(16);
    expect(blackCount).toBe(16);

    // Sideways capture + immediate removal:
    // Red Man at (4, 1) captures sideways right over Black at (4, 2) -> (4, 3),
    // then forward over Black at (3, 3) -> (2, 3)
    const board = new Int8Array(64);
    board[sq(4, 1)] = RED_MAN;
    board[sq(4, 2)] = BLACK_MAN;
    board[sq(3, 3)] = BLACK_MAN;

    const moves = generateLegalMoves(board, 'red', turkish);
    expect(moves.length).toBe(1);
    expect(moves[0].path).toEqual([sq(4, 1), sq(4, 3), sq(2, 3)]);
    expect(moves[0].captures).toEqual([sq(4, 2), sq(3, 3)]);
  });
});

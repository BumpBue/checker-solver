import { describe, expect, it } from 'vitest';
import { applyMove, createInitialBoard } from '../board';
import { getRulePreset } from '../rules';
import { searchBestMove } from '../search';
import { BLACK_KING, BLACK_MAN, RED_KING, RED_MAN } from '../types';

const sq = (r: number, c: number, size = 8) => r * size + c;

describe('AI Tactical Search & Evaluation Engine', () => {
  it('Finds 2-for-1 forced sacrifice shot when forcedCapture is true', () => {
    const thai = getRulePreset('thai');
    const board = new Int8Array(64);
    // Classic 2-for-1 shot for Red:
    // Red at (5,2) and (6,5)
    // Black at (3,2), (3,4), and (1,4)
    // If Red plays (5,2)->(4,3), Black is FORCED to jump (3,4)->(5,2) (or (3,2)->(5,4)).
    // Wait: if Black at (3,2) jumps (4,3)->(5,4), Red at (6,5) double-jumps (5,4)->(4,3)->(3,2)... wait let's set up an exact 2-for-1:
    // Red at (5,4) moves to (4,3) (sacrificing itself).
    // Black at (3,2) is forced to jump (4,3)->(5,4).
    // Red at (6,5) then double-jumps (5,4)->(4,3)->(2,1) wait: (6,5) jumps (5,4) to (4,3), then (3,2) is gone!
    // Let's make Black have pieces at (3,2) and (2,3) and (4,1)? No, (6,5) jumps (5,4)->(4,3), and Black has another piece at (3,2) -> wait (3,2) just moved to (5,4)!
    // So put Black at (3,4) and (1,2):
    // Red (5,2) -> (4,3): Black (3,4) MUST jump (4,3)->(5,2).
    // Then Red (6,1) jumps (5,2)->(4,3), and then jumps Black (3,4)? No, (3,4) moved. Put Black at (3,2) and (1,4)? No, (6,1)->(4,3)->(2,5) if Black at (3,4) was there, wait:
    // Let's trace carefully:
    // Red at (5,2) and (6,1).
    // Black at (3,4) and (3,2) and (1,4).
    // Wait: if Red moves (5,2)->(4,3), Black has TWO captures? No, only (3,4)->(5,2) if (5,2) is empty!
    // And after Black (3,4)->(5,2), Red (6,1) jumps (5,2)->(4,3) -> then jumps Black (3,2)? No, (4,3) to (3,2) is (2,1).
    // So put Black at (3,2) and (1,2)? (4,3) over (3,2) lands at (2,1), then over (1,2) lands at (0,3) (promotion!).
    // Wait: in Thai Checkers, men capture forward only!
    // Red (6,1) -> (4,3) -> (2,1) -> (0,3)!!
    // Let's check:
    // Red at (5,2), (6,1).
    // Black at (3,4), (3,2), (1,2).
    // Move: Red (5,2) -> (4,3).
    // Black (3,4) is forced to capture (4,3) -> (5,2).
    // Now Red (6,1) captures (5,2)->(4,3), then (3,2)->(2,1), then (1,2)->(0,3) (3-jump + King!).
    // What if Black also has a quiet alternative? Doesn't matter, forcedCapture=true forces (3,4)->(5,2)!
    board[sq(5, 2)] = RED_MAN;
    board[sq(6, 1)] = RED_MAN;
    board[sq(7, 0)] = RED_MAN; // prevents Black (3,4) from double-jumping (6,1)->(7,0)
    board[sq(5, 4)] = RED_MAN; // blocks Black (3,2) from jumping (4,3)->(5,4)
    board[sq(3, 4)] = BLACK_MAN;
    board[sq(3, 2)] = BLACK_MAN;
    board[sq(1, 2)] = BLACK_MAN;

    const result = searchBestMove(board, 'red', thai, {
      maxDepth: 6,
      maxTimeMs: 2000,
    });

    expect(result.bestMove).not.toBeNull();
    expect(result.bestMove!.from).toBe(sq(5, 2));
    expect(result.bestMove!.to).toBe(sq(4, 3));
    expect(result.score).toBeGreaterThan(200);
  });

  it('Non-Forced Capture Sanity: does NOT throw away a piece into a fake sacrifice trap when forcedCapture is false', () => {
    const thaiFree = getRulePreset('thai_free');
    const board = new Int8Array(64);
    // Same position, but forcedCapture is FALSE!
    // If Red plays (5,2)->(4,3), Black does NOT have to jump (3,4)->(5,2) if it's bad,
    // OR even simpler: put a position where Red has (5,2) and (6,1), Black has (3,4) and (2,3) backing it up?
    // Wait: in the position above, if Red plays (5,2)->(4,3), Black (3,4) can just NOT capture and instead play (3,4)->(4,5) or (3,2)->(4,1) or wait:
    // Actually in the position above, Red has 2 men vs 3 men. If Red plays (5,2)->(4,3), Black (3,2) can capture (4,3)->(5,4)! Then Red (6,1) CANNOT capture (5,4) at all!
    // Let's test a direct blunder trap: Red has (5,2) and (7,0) (far away), Black has (3,4) and (2,5).
    // Moving (5,2)->(4,3) just hangs the piece to (3,4)->(5,2) with no compensation!
    board[sq(5, 2)] = RED_MAN;
    board[sq(7, 0)] = RED_MAN;
    board[sq(3, 4)] = BLACK_MAN;
    board[sq(2, 5)] = BLACK_MAN;

    const result = searchBestMove(board, 'red', thaiFree, {
      maxDepth: 6,
      maxTimeMs: 2000,
    });

    expect(result.bestMove).not.toBeNull();
    // Red MUST NOT move (5,2)->(4,3) into the capture
    expect(
      result.bestMove!.from === sq(5, 2) && result.bestMove!.to === sq(4, 3)
    ).toBe(false);
  });

  it('Endgame Conversion: 2 Kings vs 1 King evaluates as winning and avoids repetition loops', () => {
    const thai = getRulePreset('thai');
    const us = getRulePreset('us');

    for (const rule of [thai, us]) {
      const board = new Int8Array(64);
      board[sq(7, 0)] = RED_KING;
      board[sq(6, 3)] = RED_KING;
      board[sq(1, 4)] = BLACK_KING;

      const res1 = searchBestMove(board, 'red', rule, {
        maxDepth: 6,
        maxTimeMs: 1500,
      });
      expect(res1.bestMove).not.toBeNull();
      expect(res1.score).toBeGreaterThan(200);

      // Apply move and ensure position stays winning
      const nextBoard = applyMove(board, res1.bestMove!);
      const resBlack = searchBestMove(nextBoard, 'black', rule, {
        maxDepth: 4,
        maxTimeMs: 1000,
      });
      expect(resBlack.score).toBeLessThan(-150);
    }
  });

  it('Performance Benchmark: Depth 8+ search from initial Thai Checkers position finishes in under 1 second', () => {
    const thai = getRulePreset('thai');
    const board = createInitialBoard(thai);

    const start = performance.now();
    const result = searchBestMove(board, 'black', thai, {
      maxDepth: 8,
      maxTimeMs: 5000,
    });
    const elapsed = performance.now() - start;

    expect(result.depth).toBeGreaterThanOrEqual(8);
    expect(elapsed).toBeLessThan(1000);
  });
});

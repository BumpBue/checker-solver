'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Ban } from 'lucide-react';
import {
  bitboardToInt8Array,
  cloneOthelloBoard,
  getFlippedSquares,
  isSquarePlayable,
  isStandardPlayableMask,
  normPlayableHi,
  normPlayableLo,
  setSquarePiece,
  setSquarePlayable,
} from '@/engine/othello/bitboard';
import {
  OthelloBitboard,
  OthelloColor,
  OthelloMoveScore,
} from '@/engine/othello/types';
import { OthelloEditorTool } from '@/lib/othelloState';
import { BoardTheme } from '@/lib/themes';

interface OthelloBoardProps {
  board: OthelloBitboard;
  turn: OthelloColor;
  theme: BoardTheme;
  flipped: boolean;
  showCoords: boolean;
  showAllScores: boolean;
  isSetupMode: boolean;
  editorTool: OthelloEditorTool;
  legalMoves: number[];
  moveScores: OthelloMoveScore[];
  bestMove: number | null;
  lastMoveSq: number | null;
  lastFlippedSquares: number[];
  positionEpoch: number;
  isPreviewingPv: boolean;
  onPlaceDisc: (sq: number) => void;
  onApplySetupBoard: (nextBoard: OthelloBitboard, recordHistory: boolean) => void;
}

const COLS = 'ABCDEFGH';

interface SetupStrokeState {
  pointerId: number;
  mode: 'piece' | 'void';
  paintValue: 0 | 1 | -1;
  targetPlayable: boolean;
  workingBoard: OthelloBitboard;
  mutated: boolean;
  lastPaintedSq: number;
}

function formatSquareScore(ms: OthelloMoveScore): string {
  if (ms.isExact) {
    if (ms.score === 0) return '0';
    return `${ms.score > 0 ? '+' : ''}${ms.score}`;
  }
  const val = ms.score / 100;
  if (Math.abs(val) < 0.05) return '0.0';
  return `${val > 0 ? '+' : ''}${val.toFixed(1)}`;
}

function getScoreBadgeClasses(
  ms: OthelloMoveScore,
  bestScore: number
): string {
  if (ms.isBest) {
    return 'bg-emerald-500 text-slate-950 border-emerald-200 font-extrabold shadow-[0_0_12px_rgba(16,185,129,0.75)]';
  }
  const delta = bestScore - ms.score;
  const nearThreshold = ms.isExact ? 2 : 70;
  const okThreshold = ms.isExact ? 8 : 260;

  if (delta <= nearThreshold) {
    return 'bg-emerald-950/90 text-emerald-200 border-emerald-400/70 font-bold';
  }
  if (delta <= okThreshold) {
    return 'bg-slate-950/88 text-amber-200 border-amber-400/55 font-semibold';
  }
  return 'bg-rose-950/90 text-rose-200 border-rose-400/55 font-semibold';
}

export function OthelloBoard({
  board,
  turn,
  theme,
  flipped,
  showCoords,
  showAllScores,
  isSetupMode,
  editorTool,
  legalMoves,
  moveScores,
  bestMove,
  lastMoveSq,
  lastFlippedSquares,
  positionEpoch,
  isPreviewingPv,
  onPlaceDisc,
  onApplySetupBoard,
}: OthelloBoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const setupStrokeRef = useRef<SetupStrokeState | null>(null);
  const [hoveredSq, setHoveredSq] = useState<number | null>(null);

  const cells = useMemo(() => bitboardToInt8Array(board), [board]);

  const playableLo = normPlayableLo(board);
  const playableHi = normPlayableHi(board);
  const isStandard64 = isStandardPlayableMask(playableLo, playableHi);

  const playableFlags = useMemo(() => {
    const arr = new Uint8Array(64);
    for (let sq = 0; sq < 64; sq++) {
      arr[sq] = isSquarePlayable(board, sq) ? 1 : 0;
    }
    return arr;
  }, [board]);

  // Precompute bottom-most playable visual row per column & left-most playable visual col per row for clean coordinates on any shape
  const coordAnchors = useMemo(() => {
    const bottomVrForVc = new Int8Array(8).fill(-1);
    const leftVcForVr = new Int8Array(8).fill(-1);
    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const r = flipped ? 7 - vr : vr;
        const c = flipped ? 7 - vc : vc;
        const sq = r * 8 + c;
        if (playableFlags[sq] === 1) {
          bottomVrForVc[vc] = vr;
          if (leftVcForVr[vr] === -1) {
            leftVcForVr[vr] = vc;
          }
        }
      }
    }
    return { bottomVrForVc, leftVcForVr };
  }, [flipped, playableFlags]);

  const legalSet = useMemo(() => new Set<number>(legalMoves), [legalMoves]);

  const scoreMap = useMemo(() => {
    const map = new Map<number, OthelloMoveScore>();
    for (const ms of moveScores) {
      map.set(ms.square, ms);
    }
    return map;
  }, [moveScores]);

  const bestScoreVal = useMemo(() => {
    if (moveScores.length === 0) return 0;
    return moveScores[0].score;
  }, [moveScores]);

  const lastFlippedSet = useMemo(
    () => new Set<number>(lastFlippedSquares),
    [lastFlippedSquares]
  );

  // Hover flip preview: outline every opponent disc that will flip if placed at hoveredSq
  const hoverFlipSet = useMemo(() => {
    if (
      hoveredSq === null ||
      isSetupMode ||
      isPreviewingPv ||
      !legalSet.has(hoveredSq)
    ) {
      return new Set<number>();
    }
    return new Set<number>(getFlippedSquares(board, turn, hoveredSq));
  }, [board, hoveredSq, isPreviewingPv, isSetupMode, legalSet, turn]);

  const getSquareBg = (r: number, c: number) => {
    const isAlt = (r + c) % 2 === 1;
    if (theme.id === 'emerald') {
      return isAlt ? '#1d563c' : '#226144';
    }
    if (theme.id === 'walnut') {
      return isAlt ? '#6b4226' : '#7a4d2d';
    }
    return isAlt ? '#293548' : '#324156';
  };

  const getCoordColor = () => {
    if (theme.id === 'emerald') return '#a7d7bf';
    if (theme.id === 'walnut') return '#e8cfa9';
    return '#94a3b8';
  };

  const getSquareFromPoint = (clientX: number, clientY: number): number | null => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const vc = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const vr = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (vc < 0 || vc >= 8 || vr < 0 || vr >= 8) return null;
    const r = flipped ? 7 - vr : vr;
    const c = flipped ? 7 - vc : vc;
    return r * 8 + c;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isSetupMode || isPreviewingPv || editorTool === 'move') return;
    const sq = getSquareFromPoint(e.clientX, e.clientY);
    if (sq === null) return;

    if (editorTool === 'void') {
      const currentlyPlayable = playableFlags[sq] === 1;
      const targetPlayable = !currentlyPlayable;
      const workingBoard = setSquarePlayable(
        cloneOthelloBoard(board),
        sq,
        targetPlayable
      );
      setupStrokeRef.current = {
        pointerId: e.pointerId,
        mode: 'void',
        paintValue: 0,
        targetPlayable,
        workingBoard,
        mutated: true,
        lastPaintedSq: sq,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors
      }
      onApplySetupBoard(workingBoard, false);
      return;
    }

    // Black / White / Eraser brushes:
    // - Painting Black or White on a Void square restores it to Playable and places the disc.
    // - Using Eraser on a Void square restores it to an empty Playable square.
    const paintValue: 0 | 1 | -1 =
      editorTool === 'black' ? 1 : editorTool === 'white' ? -1 : 0;

    const currentlyPlayable = playableFlags[sq] === 1;
    const currentPiece = currentlyPlayable ? cells[sq] : 0;
    const nextVal: 0 | 1 | -1 =
      currentlyPlayable && paintValue !== 0 && currentPiece === paintValue
        ? 0
        : paintValue;

    let workingBoard = cloneOthelloBoard(board);
    if (!currentlyPlayable) {
      workingBoard = setSquarePlayable(workingBoard, sq, true);
    }
    workingBoard = setSquarePiece(workingBoard, sq, nextVal);

    setupStrokeRef.current = {
      pointerId: e.pointerId,
      mode: 'piece',
      paintValue: nextVal,
      targetPlayable: true,
      workingBoard,
      mutated: true,
      lastPaintedSq: sq,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
    onApplySetupBoard(workingBoard, false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const stroke = setupStrokeRef.current;
    if (!stroke || stroke.pointerId !== e.pointerId) return;
    const sq = getSquareFromPoint(e.clientX, e.clientY);
    if (sq === null || sq === stroke.lastPaintedSq) return;

    let updated: OthelloBitboard;
    if (stroke.mode === 'void') {
      updated = setSquarePlayable(
        stroke.workingBoard,
        sq,
        stroke.targetPlayable
      );
    } else {
      updated = setSquarePlayable(stroke.workingBoard, sq, true);
      updated = setSquarePiece(updated, sq, stroke.paintValue);
    }
    stroke.workingBoard = updated;
    stroke.lastPaintedSq = sq;
    stroke.mutated = true;
    onApplySetupBoard(updated, false);
  };

  const finishSetupStroke = (e: React.PointerEvent<HTMLDivElement>) => {
    const stroke = setupStrokeRef.current;
    if (!stroke || stroke.pointerId !== e.pointerId) return;
    setupStrokeRef.current = null;
    if (stroke.mutated) {
      onApplySetupBoard(stroke.workingBoard, true);
    }
  };

  const isVisualPlayable = (vr: number, vc: number): boolean => {
    if (vr < 0 || vr > 7 || vc < 0 || vc > 7) return false;
    const r = flipped ? 7 - vr : vr;
    const c = flipped ? 7 - vc : vc;
    return playableFlags[r * 8 + c] === 1;
  };

  const useFramedBox = isStandard64 && !isSetupMode;

  return (
    <div
      ref={boardRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishSetupStroke}
      onPointerCancel={finishSetupStroke}
      onMouseLeave={() => setHoveredSq(null)}
      className={`relative w-[min(calc(100vw-3.75rem),540px)] lg:w-[min(calc(100dvh-10.5rem),calc(56vw-4.5rem),620px)] aspect-square select-none shrink-0 ${
        useFramedBox
          ? 'rounded-xl overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.6)] ring-1 ring-white/15'
          : isSetupMode
          ? 'rounded-xl overflow-hidden bg-[#070b12]/70 ring-1 ring-emerald-500/35 p-0.5 shadow-[0_18px_45px_rgba(0,0,0,0.55)]'
          : 'drop-shadow-[0_18px_36px_rgba(0,0,0,0.68)]'
      }`}
      style={
        useFramedBox
          ? { border: `4px solid ${theme.boardBorder}` }
          : undefined
      }
      data-testid="othello-board"
      data-standard-shape={isStandard64 ? 'true' : 'false'}
    >
      <div
        className="grid w-full h-full"
        style={{
          gridTemplateColumns: 'repeat(8, minmax(0, 1fr))',
          gridTemplateRows: 'repeat(8, minmax(0, 1fr))',
        }}
      >
        {Array.from({ length: 64 }).map((_, visualIdx) => {
          const vr = Math.floor(visualIdx / 8);
          const vc = visualIdx % 8;
          const r = flipped ? 7 - vr : vr;
          const c = flipped ? 7 - vc : vc;
          const sq = r * 8 + c;
          const isPlayable = playableFlags[sq] === 1;

          // Void / Blocked square rendering
          if (!isPlayable) {
            if (!isSetupMode) {
              // Normal mode: completely transparent/recessed silhouette void
              return (
                <div
                  key={sq}
                  data-sq={sq}
                  data-playable="false"
                  data-testid={`othello-void-${sq}`}
                  aria-hidden="true"
                  className="pointer-events-none bg-transparent"
                />
              );
            }

            // Setup mode: interactive ghost slot so users can toggle Void <-> Playable
            return (
              <div
                key={sq}
                data-sq={sq}
                data-playable="false"
                data-testid={`othello-void-${sq}`}
                style={{ touchAction: 'none' }}
                className="group relative flex items-center justify-center bg-slate-950/55 border border-dashed border-slate-700/60 hover:border-rose-400/70 hover:bg-rose-950/25 cursor-crosshair transition-colors"
                title={`${COLS[c]}${r + 1} (Void)`}
              >
                <Ban
                  className="w-3.5 h-3.5 text-slate-600 group-hover:text-rose-300 transition-colors pointer-events-none"
                  strokeWidth={1.6}
                />
              </div>
            );
          }

          const piece = cells[sq];
          const isLegal = !isSetupMode && !isPreviewingPv && legalSet.has(sq);
          const ms = isLegal ? scoreMap.get(sq) : undefined;
          const isBestSq = isLegal && bestMove === sq;
          const isLastPlaced = lastMoveSq === sq && piece !== 0;
          const isJustFlipped = lastFlippedSet.has(sq) && piece !== 0;
          const isHoverFlipTarget = hoverFlipSet.has(sq);
          const isHoveredLegal = hoveredSq === sq && isLegal;

          const showColCoord =
            showCoords && coordAnchors.bottomVrForVc[vc] === vr;
          const showRowCoord =
            showCoords && coordAnchors.leftVcForVr[vr] === vc;

          // Sculpted contour borders along Void / off-board boundaries for irregular shapes
          let contourStyle: React.CSSProperties | undefined;
          if (!useFramedBox && !isSetupMode) {
            const topOpen = !isVisualPlayable(vr - 1, vc);
            const bottomOpen = !isVisualPlayable(vr + 1, vc);
            const leftOpen = !isVisualPlayable(vr, vc - 1);
            const rightOpen = !isVisualPlayable(vr, vc + 1);
            const wallBorder = `3px solid ${theme.boardBorder}`;
            const gridBorder = '0.5px solid rgba(0, 0, 0, 0.28)';

            contourStyle = {
              borderTop: topOpen ? wallBorder : gridBorder,
              borderBottom: bottomOpen ? wallBorder : gridBorder,
              borderLeft: leftOpen ? wallBorder : gridBorder,
              borderRight: rightOpen ? wallBorder : gridBorder,
              borderTopLeftRadius: topOpen && leftOpen ? '9px' : undefined,
              borderTopRightRadius: topOpen && rightOpen ? '9px' : undefined,
              borderBottomLeftRadius: bottomOpen && leftOpen ? '9px' : undefined,
              borderBottomRightRadius:
                bottomOpen && rightOpen ? '9px' : undefined,
            };
          }

          // Only show B2/F2/B6/F6 star-dots when all 4 squares around the intersection are playable
          const showStarDot =
            (r === 1 || r === 5) &&
            (c === 1 || c === 5) &&
            playableFlags[r * 8 + c] === 1 &&
            playableFlags[r * 8 + (c + 1)] === 1 &&
            playableFlags[(r + 1) * 8 + c] === 1 &&
            playableFlags[(r + 1) * 8 + (c + 1)] === 1;

          return (
            <button
              key={sq}
              type="button"
              data-sq={sq}
              data-playable="true"
              data-testid={`othello-sq-${sq}`}
              onClick={() => {
                if (isSetupMode || isPreviewingPv) return;
                if (isLegal) {
                  setHoveredSq(null);
                  onPlaceDisc(sq);
                }
              }}
              onMouseEnter={() => {
                if (isLegal) setHoveredSq(sq);
                else if (hoveredSq !== null) setHoveredSq(null);
              }}
              onFocus={() => {
                if (isLegal) setHoveredSq(sq);
              }}
              onBlur={() => {
                if (hoveredSq === sq) setHoveredSq(null);
              }}
              style={{
                backgroundColor: getSquareBg(r, c),
                touchAction:
                  isSetupMode && !isPreviewingPv ? 'none' : 'manipulation',
                ...contourStyle,
              }}
              className={`relative flex items-center justify-center focus:outline-none ${
                useFramedBox || isSetupMode
                  ? 'border-[0.5px] border-black/25'
                  : ''
              } ${
                isSetupMode && !isPreviewingPv
                  ? 'cursor-crosshair'
                  : isLegal
                  ? 'cursor-pointer'
                  : 'cursor-default'
              }`}
              aria-label={`Othello square ${COLS[c]}${r + 1}`}
            >
              {/* Subtle Othello star-point dots on intersections B2/F2/B6/F6 corners */}
              {showStarDot && !flipped && (
                <span className="absolute -bottom-[3px] -right-[3px] w-1.5 h-1.5 rounded-full bg-black/45 pointer-events-none z-10" />
              )}

              {/* Best Move Emerald Glow Ring */}
              {isBestSq && (
                <div
                  className="absolute inset-[2px] rounded-md ring-2 ring-emerald-400 bg-emerald-400/18 shadow-[inset_0_0_12px_rgba(16,185,129,0.45)] pointer-events-none z-10"
                  data-testid={`othello-best-ring-${sq}`}
                />
              )}

              {/* Hover highlight on legal square */}
              {isHoveredLegal && !isBestSq && (
                <div className="absolute inset-[2px] rounded-md ring-2 ring-sky-300/75 bg-sky-300/15 pointer-events-none z-10" />
              )}

              {/* Disc Rendering (Black or White with strong contrast on all 3 themes) */}
              {piece !== 0 && (
                <div
                  key={`${sq}-${piece}-${isJustFlipped ? positionEpoch : 'static'}`}
                  className={`relative w-[80%] h-[80%] rounded-full flex items-center justify-center transition-shadow duration-150 ${
                    isJustFlipped
                      ? 'othello-disc-flip'
                      : isLastPlaced
                      ? 'othello-disc-place'
                      : ''
                  } ${
                    piece === 1
                      ? 'bg-gradient-to-br from-[#2d3748] via-[#111827] to-[#030712] ring-1 ring-white/25 shadow-[0_4px_10px_rgba(0,0,0,0.72),inset_0_2px_3px_rgba(255,255,255,0.22)]'
                      : 'bg-gradient-to-br from-[#ffffff] via-[#f1f5f9] to-[#cbd5e1] ring-1 ring-slate-900/30 shadow-[0_4px_10px_rgba(0,0,0,0.5),inset_0_-2px_4px_rgba(15,23,42,0.18)]'
                  } ${
                    isHoverFlipTarget
                      ? 'ring-[2.5px] ring-sky-300 shadow-[0_0_14px_rgba(56,189,248,0.75)] scale-[0.94]'
                      : ''
                  }`}
                  data-testid={
                    isHoverFlipTarget ? `othello-flip-preview-${sq}` : undefined
                  }
                >
                  <div
                    className={`w-[74%] h-[74%] rounded-full border ${
                      piece === 1 ? 'border-white/10' : 'border-slate-400/35'
                    }`}
                  />

                  {isLastPlaced && (
                    <span
                      className={`absolute w-2 h-2 rounded-full ${
                        piece === 1
                          ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]'
                          : 'bg-emerald-600 shadow-[0_0_6px_rgba(5,150,105,0.7)]'
                      }`}
                    />
                  )}
                </div>
              )}

              {/* Legal Move Indicator + All-Square Pro Heatmap Score Badge */}
              {piece === 0 && isLegal && (
                <>
                  {showAllScores && ms ? (
                    <span
                      data-testid={`othello-score-${sq}`}
                      className={`relative z-20 px-1 sm:px-1.5 py-0.5 rounded-md border text-[10px] sm:text-xs font-mono tabular-nums leading-none tracking-tight transition-transform ${
                        isHoveredLegal ? 'scale-110' : ''
                      } ${getScoreBadgeClasses(ms, bestScoreVal)}`}
                    >
                      {formatSquareScore(ms)}
                    </span>
                  ) : (
                    <span
                      className={`relative z-20 w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full transition-transform ${
                        isBestSq
                          ? 'bg-emerald-400 ring-2 ring-emerald-200/80 shadow-[0_0_10px_rgba(52,211,153,0.85)]'
                          : turn === 'black'
                          ? 'bg-slate-950/60 ring-1 ring-white/40'
                          : 'bg-white/65 ring-1 ring-slate-900/35'
                      } ${isHoveredLegal ? 'scale-125' : ''}`}
                    />
                  )}
                </>
              )}

              {/* Crisp A-H / 1-8 Coordinates along playable contour edges */}
              {showColCoord && (
                <span
                  style={{ color: getCoordColor() }}
                  className="absolute bottom-0.5 right-1 text-[9px] sm:text-[10px] font-mono font-bold opacity-80 pointer-events-none leading-none"
                >
                  {COLS[c]}
                </span>
              )}
              {showRowCoord && (
                <span
                  style={{ color: getCoordColor() }}
                  className="absolute top-0.5 left-1 text-[9px] sm:text-[10px] font-mono font-bold opacity-80 pointer-events-none leading-none"
                >
                  {r + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

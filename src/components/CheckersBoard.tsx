'use client';

import React, { useMemo, useState } from 'react';
import { Color, Move, RuleConfig } from '@/engine/types';
import { BoardTheme } from '@/lib/themes';
import { PieceSvg } from './PieceSvg';

export type EditorTool = 'move' | 'red_man' | 'red_king' | 'black_man' | 'black_king' | 'eraser';
export type CoordMode = 'algebraic' | 'pdn' | 'none';

interface CheckersBoardProps {
  board: Int8Array;
  turn: Color;
  rule: RuleConfig;
  theme: BoardTheme;
  flipped: boolean;
  coordMode: CoordMode;
  editorTool: EditorTool;
  legalMoves: Move[];
  bestMove: Move | null;
  previewMove: Move | null;
  lastMove: Move | null;
  isPreviewingPv: boolean;
  onExecuteMove: (move: Move) => void;
  onEditSquare: (sq: number, piece: number) => void;
}

const TOOL_TO_PIECE: Record<Exclude<EditorTool, 'move'>, number> = {
  red_man: 1,
  red_king: 2,
  black_man: -1,
  black_king: -2,
  eraser: 0,
};

export function CheckersBoard({
  board,
  turn,
  rule,
  theme,
  flipped,
  coordMode,
  editorTool,
  legalMoves,
  bestMove,
  previewMove,
  lastMove,
  isPreviewingPv,
  onExecuteMove,
  onEditSquare,
}: CheckersBoardProps) {
  const size = rule.boardSize;
  const [selection, setSelection] = useState<{
    sq: number;
    board: Int8Array;
    turn: Color;
    editorTool: EditorTool;
  } | null>(null);
  const [dragFromSq, setDragFromSq] = useState<number | null>(null);

  const selectedSq =
    selection &&
    selection.board === board &&
    selection.turn === turn &&
    selection.editorTool === editorTool
      ? selection.sq
      : null;

  const setSelectedSq = (sq: number | null) => {
    setSelection(sq === null ? null : { sq, board, turn, editorTool });
  };

  const activeLegalForSelected = useMemo(() => {
    if (selectedSq === null || editorTool !== 'move') return [];
    return legalMoves.filter((m) => m.from === selectedSq);
  }, [selectedSq, editorTool, legalMoves]);

  const legalDestMap = useMemo(() => {
    const map = new Map<number, Move>();
    for (const m of activeLegalForSelected) {
      if (!map.has(m.to)) map.set(m.to, m);
    }
    return map;
  }, [activeLegalForSelected]);

  // PDN numbering for dark squares (top-to-bottom, left-to-right)
  const pdnMap = useMemo(() => {
    const map = new Map<number, number>();
    let num = 1;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (rule.orthogonal || (r + c) % 2 === 1) {
          map.set(r * size + c, num++);
        }
      }
    }
    return map;
  }, [size, rule.orthogonal]);

  const toVisualCoords = (sq: number) => {
    const r = Math.floor(sq / size);
    const c = sq % size;
    const vr = flipped ? size - 1 - r : r;
    const vc = flipped ? size - 1 - c : c;
    return { vr, vc };
  };

  const handleSquareClick = (sq: number) => {
    if (isPreviewingPv) return;

    if (editorTool !== 'move') {
      const r = Math.floor(sq / size);
      const c = sq % size;
      if (!rule.orthogonal && (r + c) % 2 === 0) return; // ignore light squares on diagonal boards
      const targetPiece = TOOL_TO_PIECE[editorTool];
      const nextPiece = board[sq] === targetPiece ? 0 : targetPiece;
      onEditSquare(sq, nextPiece);
      return;
    }

    // Move mode
    const destMove = legalDestMap.get(sq);
    if (destMove) {
      onExecuteMove(destMove);
      setSelectedSq(null);
      return;
    }

    const piece = board[sq];
    const isTurnPiece =
      (turn === 'red' && piece > 0) || (turn === 'black' && piece < 0);

    if (isTurnPiece) {
      setSelectedSq(sq === selectedSq ? null : sq);
    } else {
      setSelectedSq(null);
    }
  };

  const handleDragStart = (sq: number) => {
    if (isPreviewingPv || editorTool !== 'move') return;
    const piece = board[sq];
    const isTurnPiece =
      (turn === 'red' && piece > 0) || (turn === 'black' && piece < 0);
    if (!isTurnPiece) return;
    setDragFromSq(sq);
    setSelectedSq(sq);
  };

  const handleDrop = (targetSq: number) => {
    if (dragFromSq === null || isPreviewingPv || editorTool !== 'move') return;
    const match = legalMoves.find(
      (m) => m.from === dragFromSq && m.to === targetSq
    );
    if (match) {
      onExecuteMove(match);
    }
    setDragFromSq(null);
    setSelectedSq(null);
  };

  const overlayMove = previewMove ?? bestMove;
  const isCandidatePreview = previewMove !== null;

  return (
    <div
      className="relative w-[320px] sm:w-[460px] lg:w-[520px] aspect-square rounded-lg overflow-hidden shadow-2xl select-none"
      style={{
        border: `4px solid ${theme.boardBorder}`,
      }}
    >
      <div
        className="grid w-full h-full"
        style={{
          gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: size * size }).map((_, visualIdx) => {
          const vr = Math.floor(visualIdx / size);
          const vc = visualIdx % size;
          const r = flipped ? size - 1 - vr : vr;
          const c = flipped ? size - 1 - vc : vc;
          const sq = r * size + c;

          const isDark = (r + c) % 2 === 1;
          const piece = board[sq];
          const isSelected = selectedSq === sq;
          const isLegalDest = legalDestMap.has(sq);
          const isLastFrom = lastMove?.from === sq;
          const isLastTo = lastMove?.to === sq;
          const isCapturedTarget = overlayMove?.captures.includes(sq) ?? false;

          const bgColor = isDark ? theme.darkSquare : theme.lightSquare;
          const coordColor = isDark ? theme.coordDark : theme.coordLight;

          const isTurnPiece =
            editorTool === 'move' &&
            !isPreviewingPv &&
            ((turn === 'red' && piece > 0) || (turn === 'black' && piece < 0));

          const showAlgCol = coordMode === 'algebraic' && vr === size - 1;
          const showAlgRow = coordMode === 'algebraic' && vc === 0;
          const pdnNum =
            coordMode === 'pdn' && (rule.orthogonal || isDark)
              ? pdnMap.get(sq)
              : undefined;

          return (
            <div
              key={sq}
              onClick={() => handleSquareClick(sq)}
              onDragOver={(e) => {
                if (isLegalDest) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDrop(sq);
              }}
              className={`relative flex items-center justify-center transition-colors ${
                editorTool !== 'move' && (rule.orthogonal || isDark)
                  ? 'cursor-crosshair'
                  : isTurnPiece || isLegalDest
                  ? 'cursor-pointer'
                  : 'cursor-default'
              }`}
              style={{ backgroundColor: bgColor }}
            >
              {/* Last move highlight */}
              {(isLastFrom || isLastTo) && (
                <div className="absolute inset-0 bg-amber-400/20 pointer-events-none" />
              )}

              {/* Selected piece highlight */}
              {isSelected && (
                <div className="absolute inset-0 ring-2 ring-inset ring-emerald-400 bg-emerald-400/20 pointer-events-none" />
              )}

              {/* Capture target ring */}
              {isCapturedTarget && (
                <div
                  className={`absolute inset-1 rounded-full border-2 border-dashed animate-pulse pointer-events-none ${
                    isCandidatePreview ? 'border-amber-400' : 'border-rose-400'
                  }`}
                />
              )}

              {/* Coordinate labels */}
              {showAlgRow && (
                <span
                  className="absolute top-0.5 left-1 text-[9px] sm:text-[10px] font-mono font-bold leading-none opacity-80 pointer-events-none"
                  style={{ color: coordColor }}
                >
                  {size - r}
                </span>
              )}
              {showAlgCol && (
                <span
                  className="absolute bottom-0.5 right-1 text-[9px] sm:text-[10px] font-mono font-bold leading-none opacity-80 pointer-events-none"
                  style={{ color: coordColor }}
                >
                  {String.fromCharCode(65 + c)}
                </span>
              )}
              {pdnNum !== undefined && (
                <span
                  className="absolute top-0.5 left-1 text-[8px] sm:text-[9px] font-mono font-semibold leading-none opacity-65 pointer-events-none"
                  style={{ color: coordColor }}
                >
                  {pdnNum}
                </span>
              )}

              {/* Legal move destination dot */}
              {isLegalDest && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                  <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-emerald-400/80 ring-4 ring-emerald-400/25 shadow" />
                </div>
              )}

              {/* Piece */}
              {piece !== 0 && (
                <div
                  draggable={isTurnPiece}
                  onDragStart={() => handleDragStart(sq)}
                  className="w-[82%] h-[82%] z-10 transition-transform duration-150 hover:scale-105"
                >
                  <PieceSvg piece={piece} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Best Move / Candidate Move SVG Arrow Overlay */}
      {overlayMove && overlayMove.path.length >= 2 && (
        <svg
          viewBox={`0 0 ${size * 100} ${size * 100}`}
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
        >
          <defs>
            <marker
              id="arrow-best"
              markerWidth="4"
              markerHeight="4"
              refX="2.5"
              refY="2"
              orient="auto"
            >
              <polygon
                points="0 0.3, 3.5 2, 0 3.7"
                fill={isCandidatePreview ? 'rgba(251, 191, 36, 0.92)' : 'rgba(16, 185, 129, 0.92)'}
              />
            </marker>
          </defs>

          {overlayMove.path.slice(0, -1).map((fromSq, idx) => {
            const toSq = overlayMove.path[idx + 1];
            const p1 = toVisualCoords(fromSq);
            const p2 = toVisualCoords(toSq);
            const x1 = p1.vc * 100 + 50;
            const y1 = p1.vr * 100 + 50;
            const x2 = p2.vc * 100 + 50;
            const y2 = p2.vr * 100 + 50;

            // Shorten end slightly so arrowhead sits cleanly inside target square
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.hypot(dx, dy) || 1;
            const ex = x2 - (dx / len) * 18;
            const ey = y2 - (dy / len) * 18;

            return (
              <g key={`${fromSq}-${toSq}-${idx}`}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={ex}
                  y2={ey}
                  stroke={
                    isCandidatePreview
                      ? 'rgba(251, 191, 36, 0.85)'
                      : 'rgba(16, 185, 129, 0.88)'
                  }
                  strokeWidth="12"
                  strokeLinecap="round"
                  markerEnd="url(#arrow-best)"
                />
                {overlayMove.path.length > 2 && (
                  <g transform={`translate(${x2}, ${y2})`}>
                    <circle
                      r="14"
                      fill={isCandidatePreview ? '#d97706' : '#059669'}
                      stroke="#0f172a"
                      strokeWidth="2.5"
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#ffffff"
                      fontSize="14"
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      {idx + 1}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

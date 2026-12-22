'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Color, Move, RuleConfig } from '@/engine/types';
import {
  ChainState,
  getMandatoryCaptureOrigins,
  getMidChainBoard,
  getTargetsForChain,
  isMidChainCapture,
} from '@/lib/multiJump';
import { CoordMode, EditorTool } from '@/lib/solverState';
import { BoardTheme } from '@/lib/themes';
import { PieceSvg } from './PieceSvg';

interface CheckersBoardProps {
  board: Int8Array;
  turn: Color;
  rule: RuleConfig;
  theme: BoardTheme;
  flipped: boolean;
  coordMode: CoordMode;
  isSetupMode: boolean;
  editorTool: EditorTool;
  legalMoves: Move[];
  chainState: ChainState | null;
  bestMove: Move | null;
  expectedReplyMove: Move | null;
  candidatePreviewMove: Move | null;
  lastMove: Move | null;
  lastMoveWasDragged: boolean;
  positionEpoch: number;
  isPreviewingPv: boolean;
  onSelectOrigin: (sq: number | null) => void;
  onAttemptTarget: (targetSq: number, wasDragged: boolean) => boolean;
  onApplySetupBoard: (nextBoard: Int8Array, recordHistory: boolean) => void;
}

const TOOL_TO_PIECE: Record<Exclude<EditorTool, 'move'>, number> = {
  red_man: 1,
  red_king: 2,
  black_man: -1,
  black_king: -2,
  eraser: 0,
};

interface ActiveDragState {
  epoch: number;
  pointerId: number;
  fromSq: number;
  piece: number;
  startX: number;
  startY: number;
  relX: number;
  relY: number;
  hoverSq: number | null;
  isDragging: boolean;
  wasAlreadySelected: boolean;
}

interface SetupStrokeState {
  pointerId: number;
  paintValue: number;
  workingBoard: Int8Array;
  mutated: boolean;
  lastPaintedSq: number;
}

export function CheckersBoard({
  board,
  turn,
  rule,
  theme,
  flipped,
  coordMode,
  isSetupMode,
  editorTool,
  legalMoves,
  chainState,
  bestMove,
  expectedReplyMove,
  candidatePreviewMove,
  lastMove,
  lastMoveWasDragged,
  positionEpoch,
  isPreviewingPv,
  onSelectOrigin,
  onAttemptTarget,
  onApplySetupBoard,
}: CheckersBoardProps) {
  const size = rule.boardSize;
  const totalSquares = size * size;
  const boardRef = useRef<HTMLDivElement | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);
  const setupStrokeRef = useRef<SetupStrokeState | null>(null);
  const activeDragRef = useRef<ActiveDragState | null>(null);

  const [dragState, setDragState] = useState<ActiveDragState | null>(null);
  const activeDrag =
    dragState && dragState.epoch === positionEpoch ? dragState : null;

  const isMidChain = isMidChainCapture(chainState);

  // Project mid-chain board when player is stepping through a multi-jump sequence
  const { board: renderedBoard, pendingCaptures } = useMemo(() => {
    if (isPreviewingPv || isSetupMode || !isMidChain) {
      return { board, pendingCaptures: [] as number[] };
    }
    return getMidChainBoard(board, turn, rule, chainState);
  }, [board, chainState, isMidChain, isPreviewingPv, isSetupMode, rule, turn]);

  const pendingCaptureSet = useMemo(
    () => new Set<number>(pendingCaptures),
    [pendingCaptures]
  );

  // Mandatory capture piece origins for pulsing ring indicator
  const mandatoryCaptureOrigins = useMemo(() => {
    if (isSetupMode || isPreviewingPv || isMidChain) return new Set<number>();
    return getMandatoryCaptureOrigins(legalMoves, rule);
  }, [isMidChain, isPreviewingPv, isSetupMode, legalMoves, rule]);

  // Valid targets for current chain / selected piece
  const chainTargets = useMemo(() => {
    if (isSetupMode || isPreviewingPv || !chainState) {
      return {
        nextStepTargets: new Set<number>(),
        shortcutTargets: new Set<number>(),
        canStopHereMove: null,
        matchingMoves: [] as Move[],
      };
    }
    return getTargetsForChain(legalMoves, chainState);
  }, [chainState, isPreviewingPv, isSetupMode, legalMoves]);

  const activeSelectedSq =
    !isSetupMode && !isPreviewingPv && chainState
      ? chainState.pathSoFar[chainState.pathSoFar.length - 1]
      : null;

  // PDN numbering for dark (or all orthogonal) playable squares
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

  const isValidSquare = (sq: number) => sq >= 0 && sq < totalSquares;

  const isPlayableSquare = (sq: number) => {
    if (!isValidSquare(sq)) return false;
    if (rule.orthogonal) return true;
    const r = Math.floor(sq / size);
    const c = sq % size;
    return (r + c) % 2 === 1;
  };

  const toVisualCoords = (sq: number) => {
    const r = Math.floor(sq / size);
    const c = sq % size;
    const vr = flipped ? size - 1 - r : r;
    const vc = flipped ? size - 1 - c : c;
    return { vr, vc };
  };

  const clientPointToSquare = (
    clientX: number,
    clientY: number
  ): { sq: number | null; relX: number; relY: number } => {
    const el = boardRef.current;
    if (!el) return { sq: null, relX: 0, relY: 0 };
    const rect = el.getBoundingClientRect();
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    if (
      rect.width <= 0 ||
      rect.height <= 0 ||
      relX < 0 ||
      relY < 0 ||
      relX >= rect.width ||
      relY >= rect.height
    ) {
      return { sq: null, relX, relY };
    }
    const vc = Math.min(size - 1, Math.max(0, Math.floor((relX / rect.width) * size)));
    const vr = Math.min(size - 1, Math.max(0, Math.floor((relY / rect.height) * size)));
    const r = flipped ? size - 1 - vr : vr;
    const c = flipped ? size - 1 - vc : vc;
    return { sq: r * size + c, relX, relY };
  };

  // Setup Mode drag-paint handlers
  const handleBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isSetupMode || isPreviewingPv) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const tool = editorTool === 'move' ? 'red_man' : editorTool;
    const { sq } = clientPointToSquare(e.clientX, e.clientY);
    if (sq === null || !isPlayableSquare(sq)) return;

    e.preventDefault();
    const targetPiece = TOOL_TO_PIECE[tool];
    const currentPiece = board[sq] ?? 0;
    const paintValue =
      targetPiece !== 0 && currentPiece === targetPiece ? 0 : targetPiece;

    const working = new Int8Array(board);
    const mutated = working[sq] !== paintValue;
    working[sq] = paintValue;

    setupStrokeRef.current = {
      pointerId: e.pointerId,
      paintValue,
      workingBoard: working,
      mutated,
      lastPaintedSq: sq,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer ID
    }

    if (mutated) {
      onApplySetupBoard(working, false);
    }
  };

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const stroke = setupStrokeRef.current;
    if (!stroke || stroke.pointerId !== e.pointerId) return;
    if (!isSetupMode || isPreviewingPv) return;

    const { sq } = clientPointToSquare(e.clientX, e.clientY);
    if (sq === null || sq === stroke.lastPaintedSq || !isPlayableSquare(sq)) {
      return;
    }

    stroke.lastPaintedSq = sq;
    if (stroke.workingBoard[sq] !== stroke.paintValue) {
      stroke.workingBoard[sq] = stroke.paintValue;
      stroke.mutated = true;
      onApplySetupBoard(stroke.workingBoard, false);
    }
  };

  const finishSetupStroke = (e: React.PointerEvent<HTMLDivElement>) => {
    const stroke = setupStrokeRef.current;
    if (!stroke || stroke.pointerId !== e.pointerId) return;
    setupStrokeRef.current = null;
    suppressNextClickRef.current = true;
    setTimeout(() => {
      suppressNextClickRef.current = false;
    }, 0);

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }

    if (stroke.mutated) {
      onApplySetupBoard(stroke.workingBoard, true);
    }
  };

  // Move Mode piece pointer drag-and-drop + tap handlers
  const handlePiecePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    sq: number,
    piece: number
  ) => {
    if (isSetupMode || isPreviewingPv) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const isMovableNow = isMidChain
      ? sq === activeSelectedSq
      : (turn === 'red' && piece > 0) || (turn === 'black' && piece < 0);

    if (!isMovableNow) return;

    e.stopPropagation();
    const { relX, relY } = clientPointToSquare(e.clientX, e.clientY);
    const wasAlreadySelected = !isMidChain && chainState?.originSq === sq;

    if (!isMidChain && chainState?.originSq !== sq) {
      onSelectOrigin(sq);
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer ID
    }

    const nextDrag: ActiveDragState = {
      epoch: positionEpoch,
      pointerId: e.pointerId,
      fromSq: sq,
      piece,
      startX: e.clientX,
      startY: e.clientY,
      relX,
      relY,
      hoverSq: sq,
      isDragging: false,
      wasAlreadySelected,
    };
    activeDragRef.current = nextDrag;
    setDragState(nextDrag);
  };

  const handlePiecePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const curDrag = activeDragRef.current;
    if (
      !curDrag ||
      curDrag.epoch !== positionEpoch ||
      curDrag.pointerId !== e.pointerId
    ) {
      return;
    }
    const dist = Math.hypot(
      e.clientX - curDrag.startX,
      e.clientY - curDrag.startY
    );
    const { sq, relX, relY } = clientPointToSquare(e.clientX, e.clientY);
    if (curDrag.isDragging || dist > 6) {
      const updated: ActiveDragState = {
        ...curDrag,
        isDragging: true,
        relX,
        relY,
        hoverSq: sq,
      };
      activeDragRef.current = updated;
      setDragState(updated);
    }
  };

  const handlePiecePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const finishedDrag = activeDragRef.current;
    if (
      !finishedDrag ||
      finishedDrag.epoch !== positionEpoch ||
      finishedDrag.pointerId !== e.pointerId
    ) {
      return;
    }
    activeDragRef.current = null;
    setDragState(null);
    suppressNextClickRef.current = true;
    setTimeout(() => {
      suppressNextClickRef.current = false;
    }, 0);

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }

    if (finishedDrag.isDragging) {
      const { sq: dropSq } = clientPointToSquare(e.clientX, e.clientY);
      if (dropSq !== null && dropSq !== finishedDrag.fromSq) {
        onAttemptTarget(dropSq, true);
      }
      return;
    }

    // Tap / Click without dragging
    if (isMidChain) {
      if (chainTargets.canStopHereMove && finishedDrag.fromSq === activeSelectedSq) {
        onAttemptTarget(finishedDrag.fromSq, false);
      }
      return;
    }

    if (finishedDrag.wasAlreadySelected) {
      onSelectOrigin(null);
    }
  };

  const handlePiecePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const curDrag = activeDragRef.current;
    if (!curDrag || curDrag.pointerId !== e.pointerId) return;
    activeDragRef.current = null;
    setDragState(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }
  };

  const handleSquareClick = (sq: number) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (isPreviewingPv || isSetupMode) return;

    if (chainState !== null) {
      const handled = onAttemptTarget(sq, false);
      if (handled) return;
      if (isMidChain) return;
    }

    const piece = renderedBoard[sq] ?? 0;
    const isTurnPiece =
      (turn === 'red' && piece > 0) || (turn === 'black' && piece < 0);

    if (isTurnPiece) {
      onSelectOrigin(chainState?.originSq === sq ? null : sq);
    } else {
      onSelectOrigin(null);
    }
  };

  const primaryOverlayMove =
    !isSetupMode && !isPreviewingPv && !isMidChain
      ? candidatePreviewMove ?? bestMove
      : null;
  const isCandidateOverlay =
    !isSetupMode && !isPreviewingPv && !isMidChain && candidatePreviewMove !== null;
  const replyOverlayMove =
    !isSetupMode &&
    !isPreviewingPv &&
    !isMidChain &&
    !isCandidateOverlay &&
    expectedReplyMove &&
    expectedReplyMove.path.length >= 2
      ? expectedReplyMove
      : null;

  const isOverlayValid = (m: Move | null): m is Move =>
    Boolean(
      m &&
        m.path.length >= 2 &&
        m.path.every((s) => s >= 0 && s < totalSquares) &&
        m.captures.every((s) => s >= 0 && s < totalSquares)
    );

  const safePrimaryOverlay = isOverlayValid(primaryOverlayMove)
    ? primaryOverlayMove
    : null;
  const safeReplyOverlay = isOverlayValid(replyOverlayMove)
    ? replyOverlayMove
    : null;
  const safeLastMove =
    lastMove &&
    isValidSquare(lastMove.from) &&
    isValidSquare(lastMove.to)
      ? lastMove
      : null;

  // Compute CSS glide vector for last non-dragged move
  const glideStyleForDest = useMemo(() => {
    if (
      !safeLastMove ||
      lastMoveWasDragged ||
      isMidChain ||
      isSetupMode ||
      renderedBoard.length !== totalSquares
    ) {
      return null;
    }
    const pFrom = toVisualCoords(safeLastMove.from);
    const pTo = toVisualCoords(safeLastMove.to);
    const dxPct = (pFrom.vc - pTo.vc) * 100;
    const dyPct = (pFrom.vr - pTo.vr) * 100;
    if (dxPct === 0 && dyPct === 0) return null;
    return {
      '--glide-x': `${dxPct}%`,
      '--glide-y': `${dyPct}%`,
    } as React.CSSProperties;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    safeLastMove,
    lastMoveWasDragged,
    isMidChain,
    isSetupMode,
    flipped,
    size,
    totalSquares,
    renderedBoard.length,
  ]);

  return (
    <div
      ref={boardRef}
      onPointerDown={handleBoardPointerDown}
      onPointerMove={handleBoardPointerMove}
      onPointerUp={finishSetupStroke}
      onPointerCancel={finishSetupStroke}
      className="relative w-[min(calc(100vw-3.75rem),540px)] lg:w-[min(calc(100dvh-10.5rem),calc(56vw-4.5rem),620px)] aspect-square rounded-xl overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.6)] ring-1 ring-white/10 select-none shrink-0"
      style={{
        border: `4px solid ${theme.boardBorder}`,
      }}
      data-testid="checkers-board"
      data-board-size={size}
    >
      <div
        className="grid w-full h-full"
        style={{
          gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: totalSquares }).map((_, visualIdx) => {
          const vr = Math.floor(visualIdx / size);
          const vc = visualIdx % size;
          const r = flipped ? size - 1 - vr : vr;
          const c = flipped ? size - 1 - vc : vc;
          const sq = r * size + c;

          const isDark = (r + c) % 2 === 1;
          const playable = rule.orthogonal || isDark;
          const piece =
            sq < renderedBoard.length ? renderedBoard[sq] : 0;

          const isSelected = activeSelectedSq === sq;
          const isNextStepTarget = chainTargets.nextStepTargets.has(sq);
          const isShortcutTarget = chainTargets.shortcutTargets.has(sq);
          const isLegalTarget = isNextStepTarget || isShortcutTarget;
          const isDragHoverTarget =
            activeDrag?.isDragging &&
            activeDrag.hoverSq === sq &&
            isLegalTarget;

          const isLastFrom = !isMidChain && safeLastMove?.from === sq;
          const isLastTo = !isMidChain && safeLastMove?.to === sq;
          const isOverlayCapture =
            safePrimaryOverlay?.captures.includes(sq) ?? false;
          const isPendingChainCapture = pendingCaptureSet.has(sq);
          const isMandatoryOrigin = mandatoryCaptureOrigins.has(sq);

          const bgColor = isDark ? theme.darkSquare : theme.lightSquare;
          const coordColor = isDark ? theme.coordDark : theme.coordLight;

          const isMovablePiece =
            !isSetupMode &&
            !isPreviewingPv &&
            piece !== 0 &&
            (isMidChain
              ? sq === activeSelectedSq
              : (turn === 'red' && piece > 0) ||
                (turn === 'black' && piece < 0));

          const isBeingDragged =
            activeDrag?.isDragging && activeDrag.fromSq === sq;

          const showAlgCol = coordMode === 'algebraic' && vr === size - 1;
          const showAlgRow = coordMode === 'algebraic' && vc === 0;
          const pdnNum =
            coordMode === 'pdn' && playable ? pdnMap.get(sq) : undefined;

          const shouldGlide =
            isLastTo && glideStyleForDest !== null && !isBeingDragged;

          return (
            <div
              key={sq}
              data-sq={sq}
              onClick={() => handleSquareClick(sq)}
              style={{
                backgroundColor: bgColor,
                touchAction:
                  isSetupMode && playable && !isPreviewingPv ? 'none' : 'pan-y',
              }}
              className={`relative flex items-center justify-center ${
                isSetupMode && playable && !isPreviewingPv
                  ? 'cursor-crosshair'
                  : isMovablePiece || isLegalTarget
                  ? 'cursor-pointer'
                  : 'cursor-default'
              }`}
            >
              {/* Last move highlight */}
              {(isLastFrom || isLastTo) && (
                <div className="absolute inset-0 bg-amber-400/22 pointer-events-none" />
              )}

              {/* Active selected square highlight */}
              {isSelected && (
                <div className="absolute inset-0 ring-2 ring-inset ring-emerald-400 bg-emerald-400/22 pointer-events-none" />
              )}

              {/* Drag hover target highlight */}
              {isDragHoverTarget && (
                <div className="absolute inset-0 ring-2 ring-inset ring-emerald-300 bg-emerald-400/30 pointer-events-none" />
              )}

              {/* Subtle pulsing ring on mandatory capture pieces when Forced Capture is ON */}
              {isMandatoryOrigin && !isSelected && (
                <div
                  className="absolute inset-1 rounded-full ring-2 ring-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.55)] animate-pulse pointer-events-none z-10"
                  data-testid={`mandatory-capture-${sq}`}
                />
              )}

              {/* Overlay capture victim target ring */}
              {isOverlayCapture && (
                <div
                  className={`absolute inset-1 rounded-full border-2 border-dashed animate-pulse pointer-events-none z-10 ${
                    isCandidateOverlay
                      ? 'border-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.45)]'
                      : 'border-rose-300 shadow-[0_0_8px_rgba(244,63,94,0.5)]'
                  }`}
                />
              )}

              {/* Coordinate labels */}
              {showAlgRow && (
                <span
                  className="absolute top-0.5 left-1 text-[9px] sm:text-[10px] font-mono tabular-nums font-bold leading-none opacity-80 pointer-events-none"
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
                  className="absolute top-0.5 left-1 text-[8px] sm:text-[9px] font-mono tabular-nums font-semibold leading-none opacity-65 pointer-events-none"
                  style={{ color: coordColor }}
                >
                  {pdnNum}
                </span>
              )}

              {/* Legal next-step destination indicator */}
              {isNextStepTarget && (
                <div
                  className="absolute inset-0 flex items-center justify-center pointer-events-none z-20"
                  data-testid={`legal-target-${sq}`}
                >
                  <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-emerald-300 ring-4 ring-slate-950/50 shadow-md" />
                </div>
              )}

              {/* Multi-jump direct final landing shortcut indicator */}
              {isShortcutTarget && (
                <div
                  className="absolute inset-0 flex items-center justify-center pointer-events-none z-20"
                  data-testid={`shortcut-target-${sq}`}
                >
                  <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 border-emerald-300 bg-slate-950/35 flex items-center justify-center shadow">
                    <div className="w-2 h-2 rounded-full bg-emerald-300" />
                  </div>
                </div>
              )}

              {/* Piece rendering */}
              {piece !== 0 && (
                <div
                  key={shouldGlide ? `glide-${sq}-${positionEpoch}` : `piece-${sq}`}
                  onPointerDown={(e) => handlePiecePointerDown(e, sq, piece)}
                  onPointerMove={handlePiecePointerMove}
                  onPointerUp={handlePiecePointerUp}
                  onPointerCancel={handlePiecePointerCancel}
                  style={{
                    ...(shouldGlide ? glideStyleForDest : undefined),
                    touchAction: isMovablePiece ? 'none' : 'pan-y',
                  }}
                  className={`w-[82%] h-[82%] z-10 transition-transform duration-150 ${
                    shouldGlide ? 'piece-glide-anim' : ''
                  } ${
                    isBeingDragged
                      ? 'opacity-30 scale-95'
                      : isPendingChainCapture
                      ? 'opacity-40 scale-90'
                      : isMovablePiece
                      ? 'hover:scale-105'
                      : ''
                  }`}
                >
                  <PieceSvg piece={piece} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Tactical SVG Overlays: Expected Reply (PV #2 Dashed) + Primary Best Move + Multi-Jump Waypoints */}
      {(safePrimaryOverlay || safeReplyOverlay || (isMidChain && chainState && chainState.pathSoFar.length >= 2)) && (
        <svg
          viewBox={`0 0 ${size * 100} ${size * 100}`}
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
        >
          <defs>
            <marker
              id="arrow-primary-best"
              markerWidth="4"
              markerHeight="4"
              refX="2.5"
              refY="2"
              orient="auto"
            >
              <polygon
                points="0 0.3, 3.5 2, 0 3.7"
                fill={
                  isCandidateOverlay
                    ? 'rgba(251, 191, 36, 0.98)'
                    : 'rgba(52, 211, 153, 0.98)'
                }
              />
            </marker>
            <marker
              id="arrow-expected-reply"
              markerWidth="3.8"
              markerHeight="3.8"
              refX="2.4"
              refY="1.9"
              orient="auto"
            >
              <polygon
                points="0 0.3, 3.3 1.9, 0 3.5"
                fill="rgba(56, 189, 248, 0.9)"
              />
            </marker>
          </defs>

          {/* Subtle Dashed Arrow for Opponent's Expected Reply (PV Move #2) */}
          {safeReplyOverlay &&
            safeReplyOverlay.path.slice(0, -1).map((fromSq, idx) => {
              const toSq = safeReplyOverlay.path[idx + 1];
              const p1 = toVisualCoords(fromSq);
              const p2 = toVisualCoords(toSq);
              const x1 = p1.vc * 100 + 50;
              const y1 = p1.vr * 100 + 50;
              const x2 = p2.vc * 100 + 50;
              const y2 = p2.vr * 100 + 50;
              const dx = x2 - x1;
              const dy = y2 - y1;
              const len = Math.hypot(dx, dy) || 1;
              const ex = x2 - (dx / len) * 20;
              const ey = y2 - (dy / len) * 20;

              return (
                <g key={`reply-${fromSq}-${toSq}-${idx}`}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={ex}
                    y2={ey}
                    stroke="rgba(9, 13, 20, 0.55)"
                    strokeWidth="11"
                    strokeDasharray="15 11"
                    strokeLinecap="round"
                  />
                  <line
                    x1={x1}
                    y1={y1}
                    x2={ex}
                    y2={ey}
                    stroke="rgba(56, 189, 248, 0.85)"
                    strokeWidth="7.5"
                    strokeDasharray="15 11"
                    strokeLinecap="round"
                    markerEnd="url(#arrow-expected-reply)"
                  />
                </g>
              );
            })}

          {/* Mid-chain traversed path trail */}
          {isMidChain &&
            chainState &&
            chainState.pathSoFar.slice(0, -1).map((fromSq, idx) => {
              const toSq = chainState.pathSoFar[idx + 1];
              if (!isValidSquare(fromSq) || !isValidSquare(toSq)) return null;
              const p1 = toVisualCoords(fromSq);
              const p2 = toVisualCoords(toSq);
              const x1 = p1.vc * 100 + 50;
              const y1 = p1.vr * 100 + 50;
              const x2 = p2.vc * 100 + 50;
              const y2 = p2.vr * 100 + 50;
              return (
                <line
                  key={`chain-trail-${fromSq}-${toSq}-${idx}`}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="rgba(52, 211, 153, 0.82)"
                  strokeWidth="8"
                  strokeDasharray="10 8"
                  strokeLinecap="round"
                />
              );
            })}

          {/* Primary Best Move / Candidate Move Arrow + Multi-Jump Waypoint Badges */}
          {safePrimaryOverlay &&
            safePrimaryOverlay.path.slice(0, -1).map((fromSq, idx) => {
              const toSq = safePrimaryOverlay.path[idx + 1];
              const p1 = toVisualCoords(fromSq);
              const p2 = toVisualCoords(toSq);
              const x1 = p1.vc * 100 + 50;
              const y1 = p1.vr * 100 + 50;
              const x2 = p2.vc * 100 + 50;
              const y2 = p2.vr * 100 + 50;

              const dx = x2 - x1;
              const dy = y2 - y1;
              const len = Math.hypot(dx, dy) || 1;
              const ex = x2 - (dx / len) * 18;
              const ey = y2 - (dy / len) * 18;

              return (
                <g key={`primary-${fromSq}-${toSq}-${idx}`}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={ex}
                    y2={ey}
                    stroke="rgba(9, 13, 20, 0.72)"
                    strokeWidth="16"
                    strokeLinecap="round"
                  />
                  <line
                    x1={x1}
                    y1={y1}
                    x2={ex}
                    y2={ey}
                    stroke={
                      isCandidateOverlay
                        ? 'rgba(251, 191, 36, 0.95)'
                        : 'rgba(52, 211, 153, 0.95)'
                    }
                    strokeWidth="11.5"
                    strokeLinecap="round"
                    markerEnd="url(#arrow-primary-best)"
                  />
                  {safePrimaryOverlay.path.length > 2 && (
                    <g transform={`translate(${x2}, ${y2})`}>
                      <circle
                        r="15"
                        fill={isCandidateOverlay ? '#d97706' : '#059669'}
                        stroke="#090d14"
                        strokeWidth="2.8"
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#ffffff"
                        fontSize="14"
                        fontWeight="bold"
                        fontFamily="var(--font-mono), monospace"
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

      {/* Smooth Floating Piece Layer During Pointer Drag */}
      {activeDrag?.isDragging && (
        <div
          className="pointer-events-none absolute top-0 left-0 z-30"
          style={{
            width: `${100 / size}%`,
            height: `${100 / size}%`,
            transform: `translate(${activeDrag.relX}px, ${activeDrag.relY}px) translate(-50%, -50%) scale(1.12)`,
          }}
        >
          <PieceSvg piece={activeDrag.piece} className="w-full h-full drop-shadow-2xl" />
        </div>
      )}
    </div>
  );
}

'use client';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowUpDown,
  Ban,
  BookOpen,
  Check,
  Cpu,
  Eraser,
  Eye,
  EyeOff,
  FastForward,
  Hand,
  Hash,
  Play,
  Redo2,
  RotateCcw,
  Server,
  Share2,
  ShieldAlert,
  Sparkles,
  Square,
  Target,
  Trash2,
  Undo2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  applyOthelloMove,
  cloneOthelloBoard,
  formatOthelloSquare,
  getDiscCounts,
  getLegalMoves,
  isOthelloGameOver,
} from '@/engine/othello/bitboard';
import {
  OTHELLO_PRESETS,
  OthelloBitboard,
  OthelloColor,
  OthelloPreset,
  OthelloSearchResult,
} from '@/engine/othello/types';
import { Dictionary } from '@/lib/i18n';
import {
  getEffectiveOthelloResult,
  OthelloAction,
  OthelloCoreState,
  OthelloEditorTool,
  shouldAutoRunOthelloSolver,
} from '@/lib/othelloState';
import { serializeOthelloStateToQuery } from '@/lib/share';
import { BoardTheme } from '@/lib/themes';
import type {
  OthelloWorkerRequest,
  OthelloWorkerResponse,
} from '@/workers/othello.worker';
import { OthelloBoard } from './OthelloBoard';
import { OthelloEvalBar } from './OthelloEvalBar';

interface OthelloWorkspaceProps {
  isActive: boolean;
  state: OthelloCoreState;
  dispatch: React.Dispatch<OthelloAction>;
  preset: OthelloPreset;
  onPresetChange: (preset: OthelloPreset) => void;
  theme: BoardTheme;
  dict: Dictionary;
}

export function OthelloWorkspace({
  isActive,
  state,
  dispatch,
  preset,
  onPresetChange,
  theme,
  dict,
}: OthelloWorkspaceProps) {
  const [showCoords, setShowCoords] = useState(true);
  const [showAllScores, setShowAllScores] = useState(true);
  const [autoSolve, setAutoSolve] = useState(true);
  const [useApiMode, setUseApiMode] = useState(false);
  const [workerFallbackActive, setWorkerFallbackActive] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const jobIdRef = useRef(0);
  const workerRef = useRef<Worker | null>(null);
  const workerBusyRef = useRef(false);
  const abortCtrlRef = useRef<AbortController | null>(null);

  const cancelInFlightWork = useCallback(() => {
    jobIdRef.current += 1;
    if (workerRef.current && workerBusyRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
      workerBusyRef.current = false;
    }
    if (abortCtrlRef.current) {
      abortCtrlRef.current.abort();
      abortCtrlRef.current = null;
    }
  }, []);

  // Cancel worker cleanly when switching away from Othello tab or unmounting
  useEffect(() => {
    if (!isActive) {
      cancelInFlightWork();
      dispatch({ type: 'SEARCH_STOP_OR_ERROR' });
    }
  }, [cancelInFlightWork, dispatch, isActive]);

  useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
      if (abortCtrlRef.current) {
        abortCtrlRef.current.abort();
        abortCtrlRef.current = null;
      }
    };
  }, []);

  const runApiFallbackSearch = useCallback(
    async (
      jobId: number,
      epoch: number,
      targetBoard: OthelloBitboard,
      targetTurn: OthelloColor,
      targetPreset: OthelloPreset
    ) => {
      const ctrl = new AbortController();
      abortCtrlRef.current = ctrl;
      try {
        const cfg = OTHELLO_PRESETS[targetPreset];
        const res = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            game: 'othello',
            board: targetBoard,
            turn: targetTurn,
            preset: targetPreset,
            maxTimeMs: Math.min(cfg.maxTimeMs, 5000),
            maxDepth: cfg.midgameDepth,
            exactEndgameEmpty: cfg.exactEndgameEmpty,
          }),
          signal: ctrl.signal,
        });
        if (!res.ok) throw new Error('Othello API request failed');
        const data = (await res.json()) as OthelloSearchResult;
        if (jobIdRef.current !== jobId) return;
        dispatch({
          type: 'SEARCH_COMPLETE',
          jobId,
          epoch,
          result: data,
        });
      } catch {
        if (jobIdRef.current === jobId) {
          dispatch({ type: 'SEARCH_STOP_OR_ERROR', jobId });
        }
      }
    },
    [dispatch]
  );

  const runSearch = useCallback(
    (
      targetBoard: OthelloBitboard,
      targetTurn: OthelloColor,
      targetPreset: OthelloPreset,
      epoch: number
    ) => {
      cancelInFlightWork();
      const jobId = ++jobIdRef.current;
      dispatch({ type: 'SEARCH_START', jobId, epoch });

      const cfg = OTHELLO_PRESETS[targetPreset];
      const shouldUseApi =
        useApiMode ||
        workerFallbackActive ||
        typeof window === 'undefined' ||
        typeof Worker === 'undefined';

      if (shouldUseApi) {
        void runApiFallbackSearch(
          jobId,
          epoch,
          targetBoard,
          targetTurn,
          targetPreset
        );
        return;
      }

      try {
        let worker = workerRef.current;
        if (!worker) {
          worker = new Worker(
            new URL('../workers/othello.worker.ts', import.meta.url),
            { type: 'module' }
          );
          workerRef.current = worker;
        }
        workerBusyRef.current = true;

        worker.onmessage = (event: MessageEvent<OthelloWorkerResponse>) => {
          const msg = event.data;
          if (!msg || msg.jobId !== jobId || jobIdRef.current !== jobId) {
            return;
          }
          if (msg.type === 'progress' && msg.result) {
            dispatch({
              type: 'SEARCH_PROGRESS',
              jobId,
              epoch,
              result: msg.result,
            });
          } else if (msg.type === 'result' && msg.result) {
            workerBusyRef.current = false;
            dispatch({
              type: 'SEARCH_COMPLETE',
              jobId,
              epoch,
              result: msg.result,
            });
          } else if (msg.type === 'error') {
            workerBusyRef.current = false;
            dispatch({ type: 'SEARCH_STOP_OR_ERROR', jobId });
          }
        };

        worker.onerror = () => {
          if (workerRef.current === worker) {
            worker.terminate();
            workerRef.current = null;
          }
          workerBusyRef.current = false;
          if (jobIdRef.current !== jobId) return;
          setWorkerFallbackActive(true);
          void runApiFallbackSearch(
            jobId,
            epoch,
            targetBoard,
            targetTurn,
            targetPreset
          );
        };

        const req: OthelloWorkerRequest = {
          type: 'search',
          jobId,
          board: targetBoard,
          turn: targetTurn,
          preset: targetPreset,
          maxTimeMs: cfg.maxTimeMs,
          maxDepth: cfg.midgameDepth,
          exactEndgameEmpty: cfg.exactEndgameEmpty,
        };
        worker.postMessage(req);
      } catch {
        workerRef.current = null;
        workerBusyRef.current = false;
        setWorkerFallbackActive(true);
        void runApiFallbackSearch(
          jobId,
          epoch,
          targetBoard,
          targetTurn,
          targetPreset
        );
      }
    },
    [
      cancelInFlightWork,
      dispatch,
      runApiFallbackSearch,
      useApiMode,
      workerFallbackActive,
    ]
  );

  const handleStopSearch = useCallback(() => {
    cancelInFlightWork();
    dispatch({ type: 'SEARCH_STOP_OR_ERROR' });
  }, [cancelInFlightWork, dispatch]);

  const shouldTrigger = isActive && shouldAutoRunOthelloSolver(state, autoSolve);
  useEffect(() => {
    cancelInFlightWork();
    if (!shouldTrigger) {
      return;
    }
    const epochSnapshot = state.positionEpoch;
    const boardSnapshot = state.board;
    const turnSnapshot = state.turn;

    const timer = setTimeout(() => {
      runSearch(boardSnapshot, turnSnapshot, preset, epochSnapshot);
    }, 45);

    return () => clearTimeout(timer);
  }, [
    cancelInFlightWork,
    preset,
    runSearch,
    shouldTrigger,
    state.board,
    state.positionEpoch,
    state.turn,
  ]);

  const legalMoves = useMemo(
    () => getLegalMoves(state.board, state.turn),
    [state.board, state.turn]
  );

  const counts = useMemo(() => getDiscCounts(state.board), [state.board]);
  const gameOver = useMemo(() => isOthelloGameOver(state.board), [state.board]);

  const effectiveResult = useMemo(
    () => getEffectiveOthelloResult(state),
    [state]
  );

  // Interactive PV Preview
  const pvPreviewState = useMemo(() => {
    if (
      state.pvPreviewIndex === null ||
      !effectiveResult ||
      effectiveResult.pv.length === 0
    ) {
      return null;
    }
    const clampedIdx = Math.min(
      state.pvPreviewIndex,
      effectiveResult.pv.length - 1
    );
    let simBoard = cloneOthelloBoard(state.board);
    let simTurn = state.turn;
    let lastSq: number | null = null;
    let lastFlips: number[] = [];

    for (let i = 0; i <= clampedIdx; i++) {
      const sq = effectiveResult.pv[i];
      const applied = applyOthelloMove(simBoard, simTurn, sq);
      if (!applied) break;
      simBoard = applied.board;
      simTurn = applied.nextTurn;
      lastSq = sq;
      lastFlips = applied.flippedSquares;
    }

    return {
      board: simBoard,
      turn: simTurn,
      lastMoveSq: lastSq,
      lastFlippedSquares: lastFlips,
      stepIndex: clampedIdx,
    };
  }, [effectiveResult, state.board, state.pvPreviewIndex, state.turn]);

  const isPreviewingPv = pvPreviewState !== null;
  const isMyTurn = state.turn === state.mySide;
  const isOpponentManualTurn = !isMyTurn && !state.peekOpponentAnalysis;
  const currentEntry = state.history[state.historyIdx];
  const passedSide = !state.isSetupMode && !isPreviewingPv && !gameOver
    ? currentEntry?.passedSide ?? null
    : null;

  const handlePlaceDisc = useCallback(
    (sq: number) => {
      cancelInFlightWork();
      dispatch({ type: 'EXECUTE_MOVE', square: sq });
    },
    [cancelInFlightWork, dispatch]
  );

  const handleApplySetupBoard = useCallback(
    (nextBoard: OthelloBitboard, recordHistory: boolean) => {
      cancelInFlightWork();
      dispatch({
        type: 'APPLY_SETUP_BOARD',
        board: nextBoard,
        recordHistory,
        label: 'Setup',
      });
    },
    [cancelInFlightWork, dispatch]
  );

  const handleUndo = useCallback(() => {
    if (state.historyIdx <= 0) return;
    cancelInFlightWork();
    dispatch({ type: 'UNDO' });
  }, [cancelInFlightWork, dispatch, state.historyIdx]);

  const handleRedo = useCallback(() => {
    if (state.historyIdx >= state.history.length - 1) return;
    cancelInFlightWork();
    dispatch({ type: 'REDO' });
  }, [cancelInFlightWork, dispatch, state.history.length, state.historyIdx]);

  const handleResetBoard = useCallback(() => {
    cancelInFlightWork();
    dispatch({ type: 'RESET_BOARD' });
  }, [cancelInFlightWork, dispatch]);

  const handleToggleMirroredStart = useCallback(() => {
    cancelInFlightWork();
    dispatch({ type: 'TOGGLE_MIRRORED_START' });
  }, [cancelInFlightWork, dispatch]);

  const handleClearBoard = useCallback(() => {
    cancelInFlightWork();
    dispatch({ type: 'CLEAR_BOARD' });
  }, [cancelInFlightWork, dispatch]);

  const handleSetTurn = useCallback(
    (nextTurn: OthelloColor) => {
      cancelInFlightWork();
      dispatch({ type: 'SET_TURN', turn: nextTurn });
    },
    [cancelInFlightWork, dispatch]
  );

  const handleToggleSetupMode = useCallback(
    (enabled?: boolean) => {
      cancelInFlightWork();
      dispatch({ type: 'TOGGLE_SETUP_MODE', enabled });
    },
    [cancelInFlightWork, dispatch]
  );

  const canApplyBestMove = Boolean(
    effectiveResult?.bestMove !== null &&
      effectiveResult?.bestMove !== undefined &&
      !isPreviewingPv &&
      !state.isSetupMode &&
      !gameOver &&
      (isMyTurn || state.peekOpponentAnalysis)
  );

  const handleApplyBestMove = useCallback(() => {
    if (
      !canApplyBestMove ||
      effectiveResult?.bestMove === null ||
      effectiveResult?.bestMove === undefined
    ) {
      return;
    }
    handlePlaceDisc(effectiveResult.bestMove);
  }, [canApplyBestMove, effectiveResult, handlePlaceDisc]);

  // Keyboard shortcuts (only active when Othello tab is active)
  useEffect(() => {
    if (!isActive || typeof window === 'undefined') return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }

      if (e.key === 'Escape') {
        if (isPreviewingPv) {
          e.preventDefault();
          dispatch({ type: 'SET_PV_PREVIEW', index: null });
          return;
        }
        if (state.isSetupMode) {
          e.preventDefault();
          handleToggleSetupMode(false);
          return;
        }
      }

      const isMod = e.ctrlKey || e.metaKey;

      if (
        (isMod && e.key.toLowerCase() === 'z' && !e.shiftKey) ||
        (!isMod && e.key === 'ArrowLeft')
      ) {
        if (isPreviewingPv) return;
        e.preventDefault();
        handleUndo();
        return;
      }

      if (
        (isMod && e.key.toLowerCase() === 'y') ||
        (isMod && e.key.toLowerCase() === 'z' && e.shiftKey) ||
        (!isMod && e.key === 'ArrowRight')
      ) {
        if (isPreviewingPv) return;
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.code === 'Space' && !isMod && !e.altKey) {
        if (target?.tagName === 'BUTTON' && !canApplyBestMove) return;
        if (canApplyBestMove) {
          e.preventDefault();
          handleApplyBestMove();
        }
        return;
      }

      if (!isMod && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        dispatch({ type: 'FLIP_BOARD' });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    canApplyBestMove,
    dispatch,
    handleApplyBestMove,
    handleRedo,
    handleToggleSetupMode,
    handleUndo,
    isActive,
    isPreviewingPv,
    state.isSetupMode,
  ]);

  const handleCopyShareLink = async () => {
    if (typeof window === 'undefined') return;
    const qs = serializeOthelloStateToQuery(state.board, state.turn);
    const url = `${window.location.origin}${window.location.pathname}?${qs}`;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      }
      window.history.replaceState(null, '', `?${qs}`);
    } catch {
      try {
        window.history.replaceState(null, '', `?${qs}`);
      } catch {
        // Ignore restricted history updates
      }
    }
  };

  const displayedBoard = pvPreviewState ? pvPreviewState.board : state.board;
  const displayedTurn = pvPreviewState ? pvPreviewState.turn : state.turn;
  const displayedLastSq = pvPreviewState
    ? pvPreviewState.lastMoveSq
    : currentEntry?.moveSq ?? null;
  const displayedLastFlips = pvPreviewState
    ? pvPreviewState.lastFlippedSquares
    : currentEntry?.flippedSquares ?? [];

  const activeEngineModeApi = useApiMode || workerFallbackActive;

  const formatMainScore = (res: OthelloSearchResult) => {
    if (res.isExact) {
      if (res.evalScore > 0) return `${dict.othelloExactWin} +${res.evalScore}`;
      if (res.evalScore < 0) return `${dict.othelloExactLoss} ${res.evalScore}`;
      return `${dict.othelloExactDraw} 0`;
    }
    const val = res.evalScore / 100;
    if (Math.abs(val) < 0.05) return '0.0';
    return `${val > 0 ? '+' : ''}${val.toFixed(1)}`;
  };

  return (
    <main className="flex-1 min-h-0 max-w-[1600px] w-full mx-auto px-3 sm:px-5 py-3 grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:gap-5 items-stretch">
      {/* Left Stage: Contextual Strip + EvalBar + OthelloBoard */}
      <section className="lg:col-span-7 flex flex-col items-center justify-center min-h-0 gap-2.5">
        {/* Contextual Strip: PV Preview OR Setup Palette OR Auto-PASS Notification */}
        {isPreviewingPv && pvPreviewState ? (
          <div
            className="w-full max-w-[660px] flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/45 text-amber-100 text-xs"
            data-testid="othello-pv-preview-banner"
          >
            <div className="flex items-center gap-2 font-medium">
              <Eye className="w-4 h-4 text-amber-300 shrink-0" strokeWidth={1.75} />
              <span>{dict.pvPreviewBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => dispatch({ type: 'SET_PV_PREVIEW', index: null })}
              data-testid="othello-exit-pv-preview"
              className="min-h-9 px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition-colors"
            >
              {dict.exitPreview}
            </button>
          </div>
        ) : state.isSetupMode ? (
          <div
            className="w-full max-w-[660px] p-2 rounded-xl bg-slate-900/95 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-2"
            data-testid="othello-setup-palette"
          >
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'black', label: dict.othelloBlackDisc },
                  { id: 'white', label: dict.othelloWhiteDisc },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    dispatch({ type: 'SET_EDITOR_TOOL', tool: item.id })
                  }
                  title={item.label}
                  data-testid={`othello-palette-${item.id}`}
                  className={`min-h-11 lg:min-h-9 px-2.5 rounded-lg border flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                    state.editorTool === item.id
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100 ring-1 ring-emerald-400/50'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full shrink-0 ${
                      item.id === 'black'
                        ? 'bg-slate-950 ring-1 ring-slate-300/75'
                        : 'bg-slate-100 ring-1 ring-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              ))}

              <button
                type="button"
                onClick={() =>
                  dispatch({
                    type: 'SET_EDITOR_TOOL',
                    tool: 'eraser' as OthelloEditorTool,
                  })
                }
                title={dict.eraser}
                data-testid="othello-palette-eraser"
                className={`min-h-11 min-w-11 lg:min-h-9 lg:min-w-9 p-1.5 rounded-lg border flex items-center justify-center transition-colors ${
                  state.editorTool === 'eraser'
                    ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <Eraser className="w-4 h-4" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={() =>
                  dispatch({
                    type: 'SET_EDITOR_TOOL',
                    tool: 'void' as OthelloEditorTool,
                  })
                }
                title={dict.othelloVoidTool}
                data-testid="othello-palette-void"
                className={`min-h-11 lg:min-h-9 px-2.5 rounded-lg border flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                  state.editorTool === 'void'
                    ? 'bg-amber-500/20 border-amber-400 text-amber-100 ring-1 ring-amber-400/50'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <Ban className="w-3.5 h-3.5 text-amber-300 shrink-0" strokeWidth={1.85} />
                <span>{dict.othelloVoidTool}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5">
                <button
                  type="button"
                  onClick={() => handleSetTurn('black')}
                  className={`min-h-11 sm:min-h-8 lg:min-h-7 px-2 rounded-md text-[11px] font-semibold transition-colors ${
                    state.turn === 'black'
                      ? 'bg-slate-700 text-slate-50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {dict.othelloBlackTurn}
                </button>
                <button
                  type="button"
                  onClick={() => handleSetTurn('white')}
                  className={`min-h-11 sm:min-h-8 lg:min-h-7 px-2 rounded-md text-[11px] font-semibold transition-colors ${
                    state.turn === 'white'
                      ? 'bg-slate-200 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {dict.othelloWhiteTurn}
                </button>
              </div>

              <button
                type="button"
                onClick={handleClearBoard}
                title={dict.clearBoard}
                className="min-h-11 lg:min-h-8 px-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-rose-300 flex items-center gap-1 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span className="hidden sm:inline">{dict.clearBoard}</span>
              </button>

              <button
                type="button"
                onClick={handleResetBoard}
                title={dict.resetToRuleDefault}
                className="min-h-11 lg:min-h-8 px-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span className="hidden sm:inline">{dict.resetToRuleDefault}</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleSetupMode(false)}
                className="min-h-11 lg:min-h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1 transition-colors"
              >
                <Check className="w-3.5 h-3.5" strokeWidth={2} />
                <span>{dict.exitSetupMode}</span>
              </button>
            </div>
          </div>
        ) : passedSide ? (
          <div
            className="w-full max-w-[660px] flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/45 text-amber-100 text-xs"
            data-testid="othello-auto-pass-banner"
          >
            <FastForward className="w-4 h-4 text-amber-300 shrink-0" strokeWidth={1.85} />
            <div className="min-w-0">
              <span className="font-bold mr-2">{dict.othelloAutoPassTitle}:</span>
              <span className="text-amber-100/90">
                {passedSide === 'black'
                  ? dict.othelloAutoPassDescBlack
                  : dict.othelloAutoPassDescWhite}
              </span>
            </div>
          </div>
        ) : null}

        {/* Centerpiece Board + Vertical Evaluation Bar */}
        <div className="flex items-stretch justify-center gap-2 sm:gap-3.5 max-w-full">
          <OthelloEvalBar
            score={effectiveResult?.evalScore ?? null}
            isExact={effectiveResult?.isExact ?? false}
            turn={state.turn}
            flipped={state.flipped}
            dict={dict}
          />
          <OthelloBoard
            board={displayedBoard}
            turn={displayedTurn}
            theme={theme}
            flipped={state.flipped}
            showCoords={showCoords}
            showAllScores={showAllScores}
            isSetupMode={state.isSetupMode}
            editorTool={state.editorTool}
            legalMoves={legalMoves}
            moveScores={effectiveResult?.moveScores ?? []}
            bestMove={effectiveResult?.bestMove ?? null}
            lastMoveSq={displayedLastSq}
            lastFlippedSquares={displayedLastFlips}
            positionEpoch={state.positionEpoch}
            isPreviewingPv={isPreviewingPv}
            onPlaceDisc={handlePlaceDisc}
            onApplySetupBoard={handleApplySetupBoard}
          />
        </div>
      </section>

      {/* Right-Hand Tactical Panel: 3 Structured Cards */}
      <aside className="lg:col-span-5 flex flex-col gap-3 min-h-0 lg:h-full lg:overflow-hidden">
        {/* CARD 1: Turn & Action Banner */}
        <div
          data-testid="othello-turn-banner"
          className={`shrink-0 rounded-xl border p-3.5 shadow-lg shadow-black/25 backdrop-blur-sm transition-colors ${
            state.isSetupMode
              ? 'border-sky-500/45 bg-sky-950/30'
              : gameOver
              ? 'border-violet-500/45 bg-violet-950/30'
              : isOpponentManualTurn
              ? 'border-amber-500/45 bg-amber-950/20'
              : 'border-emerald-500/45 bg-emerald-950/25'
          }`}
        >
          {state.isSetupMode ? (
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-500/40 flex items-center justify-center shrink-0">
                  <Wrench className="w-4 h-4 text-sky-300" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-sky-200">
                    {dict.setupModeBannerTitle}
                  </div>
                  <p className="text-[11px] text-sky-100/75 mt-0.5 leading-snug">
                    {dict.othelloSetupDesc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleSetupMode(false)}
                className="p-1.5 rounded-lg text-sky-300 hover:bg-sky-500/20 shrink-0"
                aria-label={dict.exitSetupMode}
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          ) : gameOver ? (
            <div className="flex items-center justify-between gap-2.5" data-testid="othello-gameover-banner">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-violet-500/20 border border-violet-500/40 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-4 h-4 text-violet-300" strokeWidth={1.75} />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-violet-100">
                    {dict.othelloGameOverTitle} —{' '}
                    {counts.black > counts.white
                      ? dict.othelloBlackWins
                      : counts.white > counts.black
                      ? dict.othelloWhiteWins
                      : dict.othelloDraw}
                  </div>
                  <p className="text-[11px] font-mono tabular-nums text-violet-200/85 mt-0.5">
                    {dict.othelloBlackShort} {counts.black} : {dict.othelloWhiteShort}{' '}
                    {counts.white}
                  </p>
                </div>
              </div>
            </div>
          ) : isOpponentManualTurn ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                  <Hand className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-amber-200 leading-snug">
                    {dict.othelloOpponentTurnTitle}
                  </div>
                  <p className="text-[11px] text-amber-100/75 mt-0.5 leading-snug">
                    {dict.othelloOpponentTurnDesc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  cancelInFlightWork();
                  dispatch({ type: 'ENABLE_OPPONENT_PEEK' });
                  if (!autoSolve) {
                    runSearch(
                      state.board,
                      state.turn,
                      preset,
                      state.positionEpoch
                    );
                  }
                }}
                className="min-h-10 lg:min-h-8 px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 flex items-center justify-center gap-1.5 shrink-0 transition-colors"
              >
                <Eye className="w-3.5 h-3.5 text-amber-300" strokeWidth={1.75} />
                <span>{dict.analyzeOpponentAnyway}</span>
              </button>
            </div>
          ) : (
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4 text-emerald-300" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-bold text-emerald-200">
                      {!isMyTurn && state.peekOpponentAnalysis
                        ? dict.peekingOpponentTitle
                        : state.isSearching
                        ? dict.yourTurnThinkingTitle
                        : dict.yourTurnReadyTitle}
                    </span>
                    {state.isSearching && (
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-emerald-100/75 mt-0.5 leading-snug">
                    {effectiveResult?.bestMove !== null &&
                    effectiveResult?.bestMove !== undefined
                      ? dict.yourTurnReadyDesc
                      : dict.yourTurnIdleDesc}
                  </p>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border shrink-0 ${
                  state.turn === 'black'
                    ? 'bg-slate-900 border-slate-500 text-slate-100'
                    : 'bg-slate-100 border-slate-300 text-slate-900'
                }`}
              >
                {state.turn === 'black'
                  ? dict.othelloBlackTurn
                  : dict.othelloWhiteTurn}
              </span>
            </div>
          )}
        </div>

        {/* CARD 2: Engine Telemetry & PV Card */}
        <div
          className="shrink-0 rounded-xl border border-slate-800/90 bg-[#0f1623]/90 shadow-lg shadow-black/25 backdrop-blur-sm p-3.5 space-y-3"
          data-testid="othello-telemetry-card"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold tracking-wide text-slate-400 whitespace-nowrap">
                  {dict.bestMove}
                </span>
                {effectiveResult?.isExact && (
                  <span
                    className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 text-[10px] font-mono font-bold flex items-center gap-1"
                    data-testid="othello-exact-badge"
                  >
                    <Sparkles className="w-2.5 h-2.5" strokeWidth={2} />
                    <span>{dict.othelloExactBadge}</span>
                  </span>
                )}
                {effectiveResult?.isBook && !effectiveResult.isExact && (
                  <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-200 text-[10px] font-mono font-bold flex items-center gap-1">
                    <BookOpen className="w-2.5 h-2.5" strokeWidth={2} />
                    <span>{dict.othelloBookBadge}</span>
                  </span>
                )}
              </div>

              <div className="mt-0.5 flex items-center gap-2 flex-wrap">
                <span
                  className="text-lg sm:text-xl font-mono tabular-nums font-bold tracking-tight text-emerald-400"
                  data-testid="othello-best-move"
                >
                  {isOpponentManualTurn || state.isSetupMode
                    ? '--'
                    : effectiveResult?.bestMove !== null &&
                      effectiveResult?.bestMove !== undefined
                    ? formatOthelloSquare(effectiveResult.bestMove)
                    : gameOver
                    ? dict.othelloGameOverTitle
                    : state.isSearching
                    ? dict.calculating
                    : '--'}
                </span>

                {effectiveResult && !isOpponentManualTurn && !state.isSetupMode && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono tabular-nums font-bold border ${
                      effectiveResult.evalScore > 0
                        ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-200'
                        : effectiveResult.evalScore < 0
                        ? 'bg-rose-500/15 border-rose-500/45 text-rose-200'
                        : 'bg-slate-800/80 border-slate-700 text-slate-200'
                    }`}
                    data-testid="othello-eval-pill"
                  >
                    {formatMainScore(effectiveResult)}
                  </span>
                )}
              </div>
            </div>

            {/* Heatmap Toggle + Auto-Solve + Worker/API */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowAllScores((v) => !v)}
                title={showAllScores ? dict.othelloHideScores : dict.othelloShowScores}
                data-testid="othello-scores-toggle"
                className={`min-h-11 min-w-11 sm:min-h-8 sm:min-w-0 px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                  showAllScores
                    ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-200'
                    : 'bg-slate-950/90 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {showAllScores ? (
                  <Eye className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" strokeWidth={1.85} />
                ) : (
                  <EyeOff className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" strokeWidth={1.85} />
                )}
                <span className="hidden xl:inline">{dict.othelloShowScores}</span>
              </button>

              <button
                type="button"
                onClick={() => setAutoSolve((v) => !v)}
                title={dict.autoSolve}
                className={`min-h-11 min-w-11 sm:min-h-8 sm:min-w-0 px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                  autoSolve
                    ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
                    : 'bg-slate-950/90 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Zap className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" strokeWidth={1.85} />
              </button>

              <button
                type="button"
                onClick={() => setUseApiMode((v) => !v)}
                title={
                  workerFallbackActive
                    ? dict.apiFallbackNotice
                    : activeEngineModeApi
                    ? dict.apiMode
                    : dict.workerMode
                }
                className={`min-h-11 sm:min-h-8 px-2.5 sm:px-2 py-1 rounded-lg border text-[11px] font-mono font-semibold flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                  activeEngineModeApi
                    ? 'bg-indigo-500/15 border-indigo-500/45 text-indigo-300'
                    : 'bg-slate-950/90 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                {activeEngineModeApi ? (
                  <Server className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                ) : (
                  <Cpu className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                )}
                <span>{activeEngineModeApi ? dict.apiMode : dict.workerMode}</span>
              </button>
            </div>
          </div>

          {/* 4-Column Engine Telemetry Grid */}
          <div className="grid grid-cols-4 gap-1.5">
            <div className="bg-[#090d14]/90 rounded-lg px-2.5 py-1.5 border border-slate-800/80">
              <div className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
                {dict.eval}
              </div>
              <div
                className="text-xs sm:text-sm font-mono tabular-nums font-bold text-slate-100 mt-0.5 truncate"
                data-testid="othello-telemetry-score"
              >
                {effectiveResult ? formatMainScore(effectiveResult) : '--'}
              </div>
            </div>
            <div className="bg-[#090d14]/90 rounded-lg px-2.5 py-1.5 border border-slate-800/80">
              <div className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
                {dict.depth}
              </div>
              <div
                className="text-xs sm:text-sm font-mono tabular-nums font-bold text-slate-100 mt-0.5"
                data-testid="othello-telemetry-depth"
              >
                {effectiveResult
                  ? effectiveResult.isExact
                    ? `EXACT (${effectiveResult.depth})`
                    : `d${effectiveResult.depth}`
                  : '--'}
              </div>
            </div>
            <div className="bg-[#090d14]/90 rounded-lg px-2.5 py-1.5 border border-slate-800/80">
              <div className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
                {dict.speed}
              </div>
              <div
                className="text-xs sm:text-sm font-mono tabular-nums font-bold text-slate-100 mt-0.5"
                data-testid="othello-telemetry-speed"
              >
                {effectiveResult
                  ? `${Math.max(1, Math.round(effectiveResult.nps / 1000))} kN/s`
                  : '--'}
              </div>
            </div>
            <div className="bg-[#090d14]/90 rounded-lg px-2.5 py-1.5 border border-slate-800/80">
              <div className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
                {dict.time}
              </div>
              <div className="text-xs sm:text-sm font-mono tabular-nums font-bold text-slate-100 mt-0.5">
                {effectiveResult ? `${effectiveResult.elapsedMs}ms` : '--'}
              </div>
            </div>
          </div>

          {/* Apply Best Move + Calculate/Stop */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canApplyBestMove}
              onClick={handleApplyBestMove}
              data-testid="othello-apply-best-btn"
              className="flex-1 min-h-11 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.985] disabled:opacity-40 disabled:pointer-events-none text-white text-xs sm:text-sm font-bold shadow-lg shadow-emerald-950/45 flex items-center justify-center gap-2 transition-all whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current shrink-0" strokeWidth={1.75} />
              <span>{dict.applyBestMove}</span>
              <kbd className="hidden xl:inline-block px-1.5 py-0.5 rounded bg-emerald-700/85 border border-emerald-400/40 text-[10px] font-mono">
                Space
              </kbd>
            </button>

            {state.isSearching ? (
              <button
                type="button"
                onClick={handleStopSearch}
                className="min-h-11 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shrink-0 whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current shrink-0" strokeWidth={1.75} />
                <span>{dict.stopSearch}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={state.isSetupMode || gameOver || legalMoves.length === 0}
                onClick={() => {
                  if (isOpponentManualTurn) {
                    dispatch({ type: 'ENABLE_OPPONENT_PEEK' });
                    if (!autoSolve) {
                      runSearch(
                        state.board,
                        state.turn,
                        preset,
                        state.positionEpoch
                      );
                    }
                  } else {
                    runSearch(
                      state.board,
                      state.turn,
                      preset,
                      state.positionEpoch
                    );
                  }
                }}
                title={dict.calculateBestMove}
                className="min-h-11 px-3.5 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none border border-slate-700/90 text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shrink-0 whitespace-nowrap"
              >
                <Cpu className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.75} />
                <span className="hidden sm:inline">{dict.calculateBestMove}</span>
              </button>
            )}
          </div>

          {/* 3-Preset Depth Switcher (Fast / Balanced / Deepest) */}
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'fast', label: dict.othelloFast, sub: 'd8 / E10' },
                { id: 'balanced', label: dict.othelloBalanced, sub: 'd11 / E12' },
                { id: 'deepest', label: dict.othelloDeepest, sub: 'd14 / E15' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                data-testid={`othello-preset-${p.id}`}
                onClick={() => onPresetChange(p.id)}
                className={`min-h-11 sm:min-h-9 py-1 px-2 rounded-lg text-[11px] font-semibold border flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                  preset === p.id
                    ? 'bg-emerald-600/20 border-emerald-500/60 text-emerald-200'
                    : 'bg-[#090d14]/85 border-slate-800/85 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                <span>{p.label}</span>
                <span className="text-[10px] font-mono opacity-70 hidden sm:inline">
                  {p.sub}
                </span>
              </button>
            ))}
          </div>

          {/* Interactive Principal Variation (PV) Line Strip */}
          {effectiveResult && effectiveResult.pv.length > 0 && (
            <div className="space-y-1.5 pt-1.5 border-t border-slate-800/80">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">
                  {dict.pvLine}
                </span>
                {isPreviewingPv && (
                  <button
                    type="button"
                    onClick={() =>
                      dispatch({ type: 'SET_PV_PREVIEW', index: null })
                    }
                    className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 whitespace-nowrap"
                  >
                    {dict.exitPreview}
                  </button>
                )}
              </div>
              <div
                className="flex items-center gap-1.5 overflow-x-auto pb-1"
                data-testid="othello-pv-strip"
              >
                {effectiveResult.pv.slice(0, 10).map((sq, idx) => {
                  const isSelectedPv = pvPreviewState?.stepIndex === idx;
                  return (
                    <button
                      key={`othello-pv-${idx}`}
                      type="button"
                      data-testid={`othello-pv-move-${idx}`}
                      onClick={() =>
                        dispatch({
                          type: 'SET_PV_PREVIEW',
                          index: isSelectedPv ? null : idx,
                        })
                      }
                      className={`min-h-11 sm:min-h-8 px-2 py-1 rounded-md text-[11px] font-mono tabular-nums border shrink-0 whitespace-nowrap transition-all ${
                        isSelectedPv
                          ? 'bg-amber-500/25 border-amber-400 text-amber-100 font-bold'
                          : idx === 0
                          ? 'bg-emerald-500/12 border-emerald-500/45 text-emerald-200 hover:border-emerald-400'
                          : 'bg-[#090d14]/85 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {idx + 1}. {formatOthelloSquare(sq)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* CARD 3: Board Controls & Scrollable Move History Card */}
        <div
          className="flex-1 min-h-[210px] rounded-xl border border-slate-800/90 bg-[#0f1623]/90 shadow-lg shadow-black/25 backdrop-blur-sm p-3.5 flex flex-col gap-3 overflow-hidden"
          data-testid="othello-controls-card"
        >
          <div className="shrink-0 grid grid-cols-4 gap-1.5">
            <button
              type="button"
              disabled={state.historyIdx <= 0}
              onClick={handleUndo}
              title={`${dict.undo} (Ctrl+Z)`}
              data-testid="othello-undo-btn"
              className="min-h-11 lg:min-h-9 px-1.5 rounded-lg bg-[#090d14]/90 hover:bg-slate-800/85 active:scale-[0.97] disabled:opacity-35 disabled:pointer-events-none border border-slate-800/90 text-slate-200 text-[11px] leading-tight font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>{dict.undo}</span>
            </button>

            <button
              type="button"
              disabled={state.historyIdx >= state.history.length - 1}
              onClick={handleRedo}
              title={`${dict.redo} (Ctrl+Y)`}
              data-testid="othello-redo-btn"
              className="min-h-11 lg:min-h-9 px-1.5 rounded-lg bg-[#090d14]/90 hover:bg-slate-800/85 active:scale-[0.97] disabled:opacity-35 disabled:pointer-events-none border border-slate-800/90 text-slate-200 text-[11px] leading-tight font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all whitespace-nowrap"
            >
              <Redo2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>{dict.redo}</span>
            </button>

            <button
              type="button"
              onClick={() => dispatch({ type: 'FLIP_BOARD' })}
              title={`${dict.flipBoard} (F)`}
              data-testid="othello-flip-btn"
              className="min-h-11 lg:min-h-9 px-1.5 rounded-lg bg-[#090d14]/90 hover:bg-slate-800/85 active:scale-[0.97] border border-slate-800/90 text-slate-200 text-[11px] leading-tight font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all whitespace-nowrap"
            >
              <ArrowUpDown className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>{dict.flipBoard}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCoords((v) => !v)}
              title={dict.coordsToggle}
              data-testid="othello-coords-btn"
              className="min-h-11 lg:min-h-9 px-1.5 rounded-lg bg-[#090d14]/90 hover:bg-slate-800/85 active:scale-[0.97] border border-slate-800/90 text-slate-200 text-[11px] leading-tight font-mono font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all whitespace-nowrap"
            >
              <Hash className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
              <span>{showCoords ? 'A1' : dict.coordsOff}</span>
            </button>

            <button
              type="button"
              onClick={handleResetBoard}
              title={dict.resetBoard}
              data-testid="othello-reset-btn"
              className="min-h-11 lg:min-h-9 px-1.5 rounded-lg bg-[#090d14]/90 hover:bg-slate-800/85 active:scale-[0.97] border border-slate-800/90 text-slate-200 text-[11px] leading-tight font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>{dict.resetBoard}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMirroredStart}
              title={dict.othelloStartSwapTooltip}
              aria-pressed={state.mirroredStart}
              data-testid="othello-start-swap"
              className={`min-h-11 lg:min-h-9 px-1.5 rounded-lg border text-[11px] leading-tight font-semibold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all active:scale-[0.97] whitespace-nowrap ${
                state.mirroredStart
                  ? 'bg-emerald-500/15 border-emerald-500/55 text-emerald-100'
                  : 'bg-[#090d14]/90 hover:bg-slate-800/85 border-slate-800/90 text-slate-200'
              }`}
            >
              <svg
                viewBox="0 0 16 16"
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0"
                aria-hidden="true"
              >
                <rect
                  x="0.75"
                  y="0.75"
                  width="14.5"
                  height="14.5"
                  rx="2.5"
                  fill="#1d563c"
                  stroke="rgba(148,163,184,0.45)"
                  strokeWidth="1"
                />
                <circle
                  cx="5"
                  cy="5"
                  r="2.6"
                  fill={state.mirroredStart ? '#0f172a' : '#f8fafc'}
                  stroke={state.mirroredStart ? '#94a3b8' : '#334155'}
                  strokeWidth="0.7"
                />
                <circle
                  cx="11"
                  cy="5"
                  r="2.6"
                  fill={state.mirroredStart ? '#f8fafc' : '#0f172a'}
                  stroke={state.mirroredStart ? '#334155' : '#94a3b8'}
                  strokeWidth="0.7"
                />
                <circle
                  cx="5"
                  cy="11"
                  r="2.6"
                  fill={state.mirroredStart ? '#f8fafc' : '#0f172a'}
                  stroke={state.mirroredStart ? '#334155' : '#94a3b8'}
                  strokeWidth="0.7"
                />
                <circle
                  cx="11"
                  cy="11"
                  r="2.6"
                  fill={state.mirroredStart ? '#0f172a' : '#f8fafc'}
                  stroke={state.mirroredStart ? '#94a3b8' : '#334155'}
                  strokeWidth="0.7"
                />
              </svg>
              <span className="sm:hidden">
                {state.mirroredStart
                  ? dict.othelloStartBWShort
                  : dict.othelloStartWBShort}
              </span>
              <span className="hidden sm:inline">
                {state.mirroredStart ? dict.othelloStartBW : dict.othelloStartWB}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleToggleSetupMode()}
              title={dict.setupMode}
              data-testid="othello-setup-toggle"
              className={`min-h-11 lg:min-h-9 px-1.5 rounded-lg border text-[11px] leading-tight font-semibold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all active:scale-[0.97] whitespace-nowrap ${
                state.isSetupMode
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                  : 'bg-[#090d14]/90 hover:bg-slate-800/85 border-slate-800/90 text-slate-200'
              }`}
            >
              <Wrench className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>{dict.setupMode}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyShareLink}
              title={dict.copyShareLink}
              data-testid="othello-share-btn"
              className="min-h-11 lg:min-h-9 px-1.5 rounded-lg bg-[#090d14]/90 hover:bg-slate-800/85 active:scale-[0.97] border border-slate-800/90 text-slate-200 text-[11px] leading-tight font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all whitespace-nowrap"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.85} />
              ) : (
                <Share2 className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
              )}
              <span>
                {copiedLink ? dict.linkCopied : dict.copyShareLink}
              </span>
            </button>
          </div>

          {/* Scrollable Move History */}
          <div className="flex-1 min-h-0 flex flex-col border-t border-slate-800/80 pt-2.5">
            <div className="shrink-0 flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-slate-400">
                {dict.moveHistory}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {Math.max(0, state.history.length - 1)}
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1">
              {state.history.length <= 1 ? (
                <div className="text-xs text-slate-500 py-3 text-center">
                  {dict.noMovesYet}
                </div>
              ) : (
                state.history.map((entry, idx) => {
                  const isCurrent = state.historyIdx === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        cancelInFlightWork();
                        dispatch({ type: 'JUMP_HISTORY', index: idx });
                      }}
                      className={`w-full min-h-9 lg:min-h-7 flex items-center justify-between px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums transition-colors ${
                        isCurrent
                          ? 'bg-emerald-600/20 text-emerald-200 border border-emerald-500/45 font-semibold'
                          : 'text-slate-300 hover:bg-slate-800/70 border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        {entry.movedBy && (
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              entry.movedBy === 'black'
                                ? 'bg-slate-950 ring-1 ring-slate-300/70'
                                : 'bg-slate-100 ring-1 ring-slate-500'
                            }`}
                          />
                        )}
                        <span className="truncate">
                          {idx === 0
                            ? `0. ${dict.startPosition}`
                            : `${idx}. ${entry.notation}`}
                        </span>
                      </span>
                      <span className="text-[10px] uppercase text-slate-500 shrink-0 ml-2">
                        {entry.turn}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </aside>
    </main>
  );
}

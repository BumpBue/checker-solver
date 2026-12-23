'use client';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import {
  ArrowUpDown,
  Check,
  Cpu,
  Eraser,
  Eye,
  Globe,
  Hand,
  Hash,
  Palette,
  Play,
  Redo2,
  RotateCcw,
  Server,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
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
  applyMove,
  cloneBoard,
  formatMoveNotation,
  generateLegalMoves,
} from '@/engine/board';
import { getDiscCounts, getPlayableCount } from '@/engine/othello/bitboard';
import {
  OTHELLO_PRESETS,
  OthelloPreset,
  OthelloShapeId,
} from '@/engine/othello/types';
import { RULE_PRESETS } from '@/engine/rules';
import { MATE_SCORE } from '@/engine/search';
import { Color, Move, oppositeColor, RuleConfig, SearchResult } from '@/engine/types';
import { DICTIONARIES, Locale } from '@/lib/i18n';
import {
  advanceChain,
  createInitialChain,
  getTargetsForChain,
  isMidChainCapture,
} from '@/lib/multiJump';
import {
  createInitialOthelloState,
  othelloReducer,
} from '@/lib/othelloState';
import {
  deserializeOthelloStateFromSearchParams,
  deserializeStateFromSearchParams,
  serializeStateToQuery,
} from '@/lib/share';
import {
  CoordMode,
  createInitialSolverState,
  EditorTool,
  getEffectiveSearchResult,
  SearchPreset,
  shouldAutoRunSolver,
  solverReducer,
} from '@/lib/solverState';
import { BOARD_THEMES, BoardThemeId } from '@/lib/themes';
import type { WorkerRequest, WorkerResponse } from '@/workers/engine.worker';
import { CheckersBoard } from './CheckersBoard';
import { CustomRulesModal } from './CustomRulesModal';
import { EvalBar } from './EvalBar';
import { OthelloWorkspace } from './OthelloWorkspace';
import { PieceSvg } from './PieceSvg';

const STORAGE_PREFS_KEY = 'checkers_master_solver_prefs_v1';

interface StoredPrefs {
  locale?: Locale;
  themeId?: BoardThemeId;
  coordMode?: CoordMode;
}

export type ActiveGame = 'checkers' | 'othello';

export function SolverDashboard() {
  const [activeGame, setActiveGame] = useState<ActiveGame>('checkers');

  const [state, dispatch] = useReducer(
    solverReducer,
    'thai',
    createInitialSolverState
  );

  const [othelloState, othelloDispatch] = useReducer(
    othelloReducer,
    undefined,
    createInitialOthelloState
  );
  const [othelloPreset, setOthelloPreset] = useState<OthelloPreset>('balanced');

  const [locale, setLocale] = useState<Locale>('th');
  const dict = DICTIONARIES[locale];

  const [themeId, setThemeId] = useState<BoardThemeId>('emerald');
  const theme = BOARD_THEMES[themeId];

  const [coordMode, setCoordMode] = useState<CoordMode>('algebraic');
  const [autoSolve, setAutoSolve] = useState(true);
  const [useApiMode, setUseApiMode] = useState(false);
  const [workerFallbackActive, setWorkerFallbackActive] = useState(false);
  const [searchPreset, setSearchPreset] = useState<SearchPreset>('deep');
  const [fixedDepth, setFixedDepth] = useState(10);

  const [isCustomRulesOpen, setIsCustomRulesOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Monotonic jobId & Worker lifecycle refs
  const jobIdRef = useRef(0);
  const workerRef = useRef<Worker | null>(null);
  const workerBusyRef = useRef(false);
  const abortCtrlRef = useRef<AbortController | null>(null);
  const prefsHydratedRef = useRef(false);

  // Hydrate user UI preferences & shared URL state safely on client mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let savedPrefs: StoredPrefs | null = null;
    try {
      const raw = window.localStorage.getItem(STORAGE_PREFS_KEY);
      if (raw) {
        savedPrefs = JSON.parse(raw) as StoredPrefs;
      }
    } catch {
      // Ignore storage access errors in private/sandboxed browsing
    }

    const restoredOthelloUrl = window.location.search
      ? deserializeOthelloStateFromSearchParams(window.location.search)
      : null;

    const restoredUrl =
      !restoredOthelloUrl && window.location.search
        ? deserializeStateFromSearchParams(window.location.search)
        : null;

    const timer = setTimeout(() => {
      if (savedPrefs) {
        if (savedPrefs.locale === 'th' || savedPrefs.locale === 'en') {
          setLocale(savedPrefs.locale);
        }
        if (savedPrefs.themeId && savedPrefs.themeId in BOARD_THEMES) {
          setThemeId(savedPrefs.themeId);
        }
        if (
          savedPrefs.coordMode === 'algebraic' ||
          savedPrefs.coordMode === 'pdn' ||
          savedPrefs.coordMode === 'none'
        ) {
          setCoordMode(savedPrefs.coordMode);
        }
      }
      prefsHydratedRef.current = true;

      if (restoredOthelloUrl) {
        setActiveGame('othello');
        othelloDispatch({
          type: 'RESTORE_SHARED_STATE',
          board: restoredOthelloUrl.board,
          turn: restoredOthelloUrl.turn,
        });
      } else if (restoredUrl) {
        dispatch({
          type: 'RESTORE_SHARED_STATE',
          board: restoredUrl.board,
          turn: restoredUrl.turn,
          rule: restoredUrl.rule,
        });
      }
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  // Persist lightweight UI preferences safely after hydration
  useEffect(() => {
    if (typeof window === 'undefined' || !prefsHydratedRef.current) return;
    try {
      const prefs: StoredPrefs = { locale, themeId, coordMode };
      window.localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota / security errors
    }
  }, [coordMode, locale, themeId]);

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
      targetBoard: Int8Array,
      targetTurn: Color,
      targetRule: RuleConfig,
      maxTimeMs: number,
      maxDepth: number
    ) => {
      const ctrl = new AbortController();
      abortCtrlRef.current = ctrl;
      try {
        const res = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            board: Array.from(targetBoard),
            turn: targetTurn,
            ruleConfig: targetRule,
            maxTimeMs: Math.min(maxTimeMs, 5000),
            maxDepth,
          }),
          signal: ctrl.signal,
        });
        if (!res.ok) throw new Error('API request failed');
        const data = (await res.json()) as SearchResult;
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
    []
  );

  const runSearch = useCallback(
    (
      targetBoard: Int8Array,
      targetTurn: Color,
      targetRule: RuleConfig,
      epoch: number
    ) => {
      cancelInFlightWork();
      const jobId = ++jobIdRef.current;
      dispatch({ type: 'SEARCH_START', jobId, epoch });

      const maxTimeMs =
        searchPreset === 'fast'
          ? 1200
          : searchPreset === 'deep'
          ? 3000
          : searchPreset === 'ultra'
          ? 7000
          : 4500;
      const maxDepth = searchPreset === 'fixed' ? fixedDepth : 16;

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
          targetRule,
          maxTimeMs,
          maxDepth
        );
        return;
      }

      try {
        let worker = workerRef.current;
        if (!worker) {
          worker = new Worker(
            new URL('../workers/engine.worker.ts', import.meta.url),
            { type: 'module' }
          );
          workerRef.current = worker;
        }
        workerBusyRef.current = true;

        worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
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
            targetRule,
            maxTimeMs,
            maxDepth
          );
        };

        const req: WorkerRequest = {
          type: 'search',
          jobId,
          board: Array.from(targetBoard),
          turn: targetTurn,
          ruleConfig: targetRule,
          maxTimeMs,
          maxDepth,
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
          targetRule,
          maxTimeMs,
          maxDepth
        );
      }
    },
    [
      cancelInFlightWork,
      fixedDepth,
      runApiFallbackSearch,
      searchPreset,
      useApiMode,
      workerFallbackActive,
    ]
  );

  const handleStopSearch = useCallback(() => {
    cancelInFlightWork();
    dispatch({ type: 'SEARCH_STOP_OR_ERROR' });
  }, [cancelInFlightWork]);

  // Auto-trigger or pause Checkers Solver whenever positionEpoch, activeGame, or solver flags change
  const isCheckersActive = activeGame === 'checkers';
  const shouldTrigger = isCheckersActive && shouldAutoRunSolver(state, autoSolve);
  useEffect(() => {
    if (!shouldTrigger) {
      cancelInFlightWork();
      if (!isCheckersActive) {
        dispatch({ type: 'SEARCH_STOP_OR_ERROR' });
      }
      return;
    }
    const epochSnapshot = state.positionEpoch;
    const boardSnapshot = state.board;
    const turnSnapshot = state.turn;
    const ruleSnapshot = state.rule;

    const timer = setTimeout(() => {
      runSearch(boardSnapshot, turnSnapshot, ruleSnapshot, epochSnapshot);
    }, 65);

    return () => clearTimeout(timer);
  }, [
    cancelInFlightWork,
    isCheckersActive,
    runSearch,
    shouldTrigger,
    state.board,
    state.positionEpoch,
    state.rule,
    state.turn,
  ]);

  const legalMoves = useMemo(() => {
    if (state.board.length !== state.rule.boardSize * state.rule.boardSize) {
      return [];
    }
    return generateLegalMoves(state.board, state.turn, state.rule);
  }, [state.board, state.rule, state.turn]);

  const effectiveSearchResult = useMemo(
    () => getEffectiveSearchResult(state),
    [state]
  );

  // Projected PV Line Preview state
  const pvPreviewState = useMemo(() => {
    if (
      state.pvPreviewIndex === null ||
      !effectiveSearchResult ||
      effectiveSearchResult.pv.length === 0
    ) {
      return null;
    }
    const clampedIdx = Math.min(
      state.pvPreviewIndex,
      effectiveSearchResult.pv.length - 1
    );
    let simBoard = cloneBoard(state.board);
    let simTurn = state.turn;
    let lastM: Move | null = null;
    const expectedLen = state.rule.boardSize * state.rule.boardSize;

    for (let i = 0; i <= clampedIdx; i++) {
      const m = effectiveSearchResult.pv[i];
      if (!m || m.from >= expectedLen || m.to >= expectedLen) break;
      lastM = m;
      simBoard = applyMove(simBoard, m);
      simTurn = oppositeColor(simTurn);
    }
    return {
      board: simBoard,
      turn: simTurn,
      lastMove: lastM,
      stepIndex: clampedIdx,
    };
  }, [
    effectiveSearchResult,
    state.board,
    state.pvPreviewIndex,
    state.rule.boardSize,
    state.turn,
  ]);

  const isPreviewingPv = pvPreviewState !== null;
  const isMidChain = isMidChainCapture(state.chainState);
  const isMyTurn = state.turn === state.mySide;
  const isOpponentManualTurn = !isMyTurn && !state.peekOpponentAnalysis;

  const chainTargets = useMemo(
    () => getTargetsForChain(legalMoves, state.chainState),
    [legalMoves, state.chainState]
  );

  // Board interaction handlers (every state mutation immediately invalidates in-flight Worker jobId!)
  const handleExecuteMove = useCallback(
    (move: Move, wasDragged = false) => {
      cancelInFlightWork();
      dispatch({ type: 'EXECUTE_MOVE', move, wasDragged });
    },
    [cancelInFlightWork]
  );

  const handleSelectOrigin = useCallback((sq: number | null) => {
    dispatch({
      type: 'SET_CHAIN_STATE',
      chainState: sq === null ? null : createInitialChain(sq),
    });
  }, []);

  const handleAttemptTarget = useCallback(
    (targetSq: number, wasDragged: boolean): boolean => {
      if (!state.chainState) return false;
      const outcome = advanceChain(
        state.board,
        state.turn,
        state.rule,
        legalMoves,
        state.chainState,
        targetSq
      );
      if (outcome.status === 'completed') {
        handleExecuteMove(outcome.move, wasDragged);
        return true;
      }
      if (outcome.status === 'advanced') {
        dispatch({ type: 'SET_CHAIN_STATE', chainState: outcome.chainState });
        return true;
      }
      return false;
    },
    [
      handleExecuteMove,
      legalMoves,
      state.board,
      state.chainState,
      state.rule,
      state.turn,
    ]
  );

  const handleApplySetupBoard = useCallback(
    (nextBoard: Int8Array, recordHistory: boolean) => {
      cancelInFlightWork();
      dispatch({
        type: 'APPLY_SETUP_BOARD',
        board: nextBoard,
        recordHistory,
        label: 'Setup',
      });
    },
    [cancelInFlightWork]
  );

  const handlePresetChange = useCallback(
    (presetId: string) => {
      cancelInFlightWork();
      dispatch({ type: 'SWITCH_PRESET', presetId });
    },
    [cancelInFlightWork]
  );

  const handleToggleForcedCapture = useCallback(() => {
    cancelInFlightWork();
    dispatch({ type: 'TOGGLE_FORCED_CAPTURE' });
  }, [cancelInFlightWork]);

  const handleMySideChange = useCallback(
    (side: Color) => {
      cancelInFlightWork();
      dispatch({ type: 'SET_MY_SIDE', side });
    },
    [cancelInFlightWork]
  );

  const handleApplyCustomRules = useCallback(
    (updated: RuleConfig) => {
      cancelInFlightWork();
      dispatch({ type: 'APPLY_CUSTOM_RULES', rule: updated });
    },
    [cancelInFlightWork]
  );

  const handleUndo = useCallback(() => {
    if (state.historyIdx <= 0) return;
    cancelInFlightWork();
    dispatch({ type: 'UNDO' });
  }, [cancelInFlightWork, state.historyIdx]);

  const handleRedo = useCallback(() => {
    if (state.historyIdx >= state.history.length - 1) return;
    cancelInFlightWork();
    dispatch({ type: 'REDO' });
  }, [cancelInFlightWork, state.history.length, state.historyIdx]);

  const handleResetBoard = useCallback(() => {
    cancelInFlightWork();
    dispatch({ type: 'RESET_BOARD' });
  }, [cancelInFlightWork]);

  const handleClearBoard = useCallback(() => {
    cancelInFlightWork();
    dispatch({ type: 'CLEAR_BOARD' });
  }, [cancelInFlightWork]);

  const handleSetTurn = useCallback(
    (nextTurn: Color) => {
      cancelInFlightWork();
      dispatch({ type: 'SET_TURN', turn: nextTurn });
    },
    [cancelInFlightWork]
  );

  const handleToggleSetupMode = useCallback(
    (enabled?: boolean) => {
      cancelInFlightWork();
      dispatch({ type: 'TOGGLE_SETUP_MODE', enabled });
    },
    [cancelInFlightWork]
  );

  const canApplyBestMove = Boolean(
    effectiveSearchResult?.bestMove &&
      !isPreviewingPv &&
      !state.isSetupMode &&
      !isMidChain &&
      (isMyTurn || state.peekOpponentAnalysis)
  );

  const handleApplyBestMove = useCallback(() => {
    if (!canApplyBestMove || !effectiveSearchResult?.bestMove) return;
    handleExecuteMove(effectiveSearchResult.bestMove, false);
  }, [canApplyBestMove, effectiveSearchResult, handleExecuteMove]);

  // Desktop Keyboard Shortcuts (strictly ignored inside inputs, selects, textareas, contentEditable, or modals, and only active in Checkers mode)
  useEffect(() => {
    if (!isCheckersActive || typeof window === 'undefined') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isCustomRulesOpen) return;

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
        if (state.chainState !== null) {
          e.preventDefault();
          dispatch({ type: 'SET_CHAIN_STATE', chainState: null });
          return;
        }
        if (state.isSetupMode) {
          e.preventDefault();
          handleToggleSetupMode(false);
          return;
        }
      }

      const isMod = e.ctrlKey || e.metaKey;

      // Undo: Ctrl+Z / Cmd+Z (without Shift) or ArrowLeft
      if ((isMod && e.key.toLowerCase() === 'z' && !e.shiftKey) || (!isMod && e.key === 'ArrowLeft')) {
        if (isPreviewingPv) return;
        e.preventDefault();
        handleUndo();
        return;
      }

      // Redo: Ctrl+Y / Cmd+Y / Ctrl+Shift+Z or ArrowRight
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

      // Space: Apply Best Move
      if (e.code === 'Space' && !isMod && !e.altKey) {
        if (target?.tagName === 'BUTTON' && !canApplyBestMove) {
          return;
        }
        if (canApplyBestMove) {
          e.preventDefault();
          handleApplyBestMove();
        }
        return;
      }

      // F: Flip Board
      if (!isMod && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        dispatch({ type: 'FLIP_BOARD' });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    canApplyBestMove,
    handleApplyBestMove,
    handleRedo,
    handleToggleSetupMode,
    handleUndo,
    isCheckersActive,
    isCustomRulesOpen,
    isPreviewingPv,
    state.chainState,
    state.isSetupMode,
  ]);

  const handleCopyShareLink = async () => {
    if (typeof window === 'undefined') return;
    const qs = serializeStateToQuery(state.board, state.turn, state.rule);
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
  const displayedLastMove = pvPreviewState
    ? pvPreviewState.lastMove
    : state.history[state.historyIdx]?.move ?? null;

  const expectedReplyMove =
    effectiveSearchResult && effectiveSearchResult.pv.length >= 2
      ? effectiveSearchResult.pv[1]
      : null;

  const formatScoreText = (score: number, mateIn?: number) => {
    if (Math.abs(score) >= MATE_SCORE - 1000 && mateIn !== undefined) {
      return `${score >= 0 ? '' : '-'}M${mateIn}`;
    }
    const val = score / 100;
    if (Math.abs(val) < 0.05) return '=';
    return `${val > 0 ? '+' : ''}${val.toFixed(2)}`;
  };

  const cycleCoordMode = () => {
    setCoordMode((prev) =>
      prev === 'algebraic' ? 'pdn' : prev === 'pdn' ? 'none' : 'algebraic'
    );
  };

  const coordBadgeText =
    coordMode === 'algebraic'
      ? dict.coordsAlgebraic
      : coordMode === 'pdn'
      ? dict.coordsPdn
      : dict.coordsOff;

  const activeEngineModeApi = useApiMode || workerFallbackActive;

  const othelloCounts = useMemo(
    () => getDiscCounts(othelloState.board),
    [othelloState.board]
  );
  const othelloPlayableCount = useMemo(
    () => getPlayableCount(othelloState.board),
    [othelloState.board]
  );
  const othelloExactActive =
    othelloCounts.empty <= OTHELLO_PRESETS[othelloPreset].exactEndgameEmpty ||
    Boolean(othelloState.searchResult?.isExact);

  const handleCycleTheme = useCallback(() => {
    const order: BoardThemeId[] = ['emerald', 'walnut', 'slate'];
    setThemeId((prev) => order[(order.indexOf(prev) + 1) % order.length]);
  }, []);

  const handleSwitchGame = useCallback(
    (nextGame: ActiveGame) => {
      if (nextGame === activeGame) return;
      cancelInFlightWork();
      setActiveGame(nextGame);
    },
    [activeGame, cancelInFlightWork]
  );

  return (
    <div className="min-h-dvh lg:h-dvh lg:max-h-dvh lg:overflow-hidden flex flex-col studio-canvas text-slate-100">
      {/* Compact Top Bar */}
      <header className="shrink-0 border-b border-slate-800/80 bg-[#0b1019]/90 backdrop-blur-md z-30">
        <div className="max-w-[1600px] mx-auto px-2.5 sm:px-5 py-1.5 lg:py-0 lg:h-14 flex flex-wrap lg:flex-nowrap items-center justify-between gap-1.5 sm:gap-2">
          {/* App Brand + Game Switcher */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/35 shadow-inner flex items-center justify-center shrink-0">
              <svg viewBox="0 0 32 32" className="w-5 h-5" aria-hidden="true">
                <rect x="4" y="4" width="10" height="10" rx="1.5" fill="#10b981" />
                <rect x="18" y="4" width="10" height="10" rx="1.5" fill="#334155" />
                <rect x="4" y="18" width="10" height="10" rx="1.5" fill="#334155" />
                <circle cx="23" cy="23" r="5" fill="#ef4444" stroke="#fef08a" strokeWidth="1.5" />
              </svg>
            </div>
            <div className="min-w-0 hidden sm:block">
              <h1 className="text-sm font-bold tracking-tight text-slate-50 truncate leading-tight">
                {dict.appTitle}
              </h1>
            </div>

            {/* Segmented Game Switcher */}
            <div
              className="min-h-11 lg:min-h-9 flex items-center rounded-lg bg-slate-900/95 border border-slate-800 p-0.5 shrink-0"
              role="tablist"
              aria-label="Game Selector"
              data-testid="game-switcher"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeGame === 'checkers'}
                onClick={() => handleSwitchGame('checkers')}
                data-testid="game-tab-checkers"
                className={`min-h-11 lg:min-h-7 px-2 sm:px-2.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
                  activeGame === 'checkers'
                    ? 'bg-emerald-600/25 border border-emerald-500/60 text-emerald-100 shadow-sm'
                    : 'border border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {dict.gameCheckers}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeGame === 'othello'}
                onClick={() => handleSwitchGame('othello')}
                data-testid="game-tab-othello"
                className={`min-h-11 lg:min-h-7 px-2 sm:px-2.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
                  activeGame === 'othello'
                    ? 'bg-emerald-600/25 border border-emerald-500/60 text-emerald-100 shadow-sm'
                    : 'border border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="sm:hidden">{dict.gameOthelloShort}</span>
                <span className="hidden sm:inline">{dict.gameOthello}</span>
              </button>
            </div>
          </div>

          {/* Center Tactical Bar: Adapts Contextually to Checkers vs Othello */}
          {activeGame === 'checkers' ? (
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 order-3 lg:order-2 w-full lg:w-auto justify-between lg:justify-center">
              {/* Ruleset Selector + 8x8 / 10x10 Badge + Custom Rules Trigger */}
              <div className="flex items-center gap-1.5 w-full sm:w-auto min-w-0">
                <div className="relative flex items-center flex-1 sm:flex-initial min-w-0">
                  <select
                    value={state.rule.id}
                    onChange={(e) => handlePresetChange(e.target.value)}
                    aria-label={dict.rulesetAndRules}
                    data-testid="ruleset-select"
                    className="min-h-11 lg:min-h-9 w-full min-w-[140px] sm:min-w-0 sm:w-auto sm:max-w-[190px] xl:max-w-[230px] pl-2.5 pr-7 py-1 rounded-lg bg-slate-900/95 border border-slate-800 hover:border-slate-700 text-xs font-medium text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 truncate transition-colors"
                  >
                    {state.rule.id === 'custom' && (
                      <option value="custom">
                        {locale === 'th' ? state.rule.nameTh : state.rule.name}
                      </option>
                    )}
                    {RULE_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {locale === 'th' ? preset.nameTh : preset.name}
                      </option>
                    ))}
                  </select>
                </div>

                <span
                  className="px-2 py-1 rounded-md bg-slate-900/95 border border-slate-700/80 text-[11px] font-mono tabular-nums font-semibold text-emerald-300 shrink-0 whitespace-nowrap"
                  data-testid="board-size-badge"
                >
                  {state.rule.boardSize}x{state.rule.boardSize}
                </span>

                <button
                  type="button"
                  onClick={() => setIsCustomRulesOpen(true)}
                  title={dict.customRulesTitle}
                  data-testid="custom-rules-trigger"
                  className="min-h-11 min-w-11 lg:min-h-9 lg:min-w-0 lg:px-2.5 rounded-lg bg-slate-900/95 border border-slate-800 hover:border-slate-700 hover:bg-slate-800/70 active:scale-[0.98] text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 transition-all shrink-0 whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.75} />
                  <span className="hidden 2xl:inline">{dict.customRules}</span>
                </button>
              </div>

              {/* Prominent Forced Capture Pill Switch */}
              <button
                type="button"
                role="switch"
                aria-checked={state.rule.forcedCapture}
                onClick={handleToggleForcedCapture}
                title={
                  state.rule.forcedCapture
                    ? dict.forcedCaptureDescOn
                    : dict.forcedCaptureDescOff
                }
                data-testid="forced-capture-switch"
                className={`min-h-11 lg:min-h-9 px-2.5 rounded-full border flex items-center gap-1.5 text-xs font-semibold transition-all active:scale-[0.98] shrink-0 whitespace-nowrap ${
                  state.rule.forcedCapture
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-200 hover:bg-amber-500/20'
                    : 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200 hover:bg-emerald-500/20'
                }`}
              >
                {state.rule.forcedCapture ? (
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" strokeWidth={1.85} />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.85} />
                )}
                <span>
                  {state.rule.forcedCapture ? dict.forcedShortOn : dict.forcedShortOff}
                </span>
                <span
                  className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors shrink-0 ${
                    state.rule.forcedCapture ? 'bg-amber-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`h-3 w-3 rounded-full bg-white shadow-sm transition-transform ${
                      state.rule.forcedCapture ? 'translate-x-3' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>

              {/* My Side Switcher (Red / Black) */}
              <div
                className="min-h-11 lg:min-h-9 flex items-center rounded-lg bg-slate-900/95 border border-slate-800 p-0.5 shrink-0"
                role="group"
                aria-label={dict.mySideLabel}
              >
                <span className="hidden xl:inline text-[11px] font-medium text-slate-400 px-2 select-none whitespace-nowrap">
                  {dict.mySideLabel}
                </span>
                <button
                  type="button"
                  onClick={() => handleMySideChange('red')}
                  data-testid="my-side-red"
                  className={`min-h-11 sm:min-h-8 lg:min-h-7 px-2.5 sm:px-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    state.mySide === 'red'
                      ? 'bg-red-600/25 border border-red-500/60 text-red-100 shadow-sm'
                      : 'border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 ring-1 ring-red-300/60 shrink-0" />
                  <span>{dict.mySideRed}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleMySideChange('black')}
                  data-testid="my-side-black"
                  className={`min-h-11 sm:min-h-8 lg:min-h-7 px-2.5 sm:px-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    state.mySide === 'black'
                      ? 'bg-slate-700/85 border border-slate-400/60 text-slate-50 shadow-sm'
                      : 'border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-950 ring-1 ring-slate-300/75 shrink-0" />
                  <span>{dict.mySideBlack}</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              className="flex flex-nowrap sm:flex-wrap items-center gap-1 sm:gap-2 order-3 lg:order-2 w-full lg:w-auto justify-between lg:justify-center"
              data-testid="othello-topbar-controls"
            >
              {/* Othello Board Shape Selector */}
              <select
                value={othelloState.shapeId}
                onChange={(e) => {
                  const next = e.target.value as OthelloShapeId;
                  if (next === 'custom') return;
                  othelloDispatch({ type: 'SWITCH_SHAPE', shapeId: next });
                }}
                aria-label={dict.othelloShapeLabel}
                data-testid="othello-shape-select"
                className="min-h-11 lg:min-h-9 flex-1 min-w-0 max-w-[124px] sm:max-w-[170px] sm:flex-initial pl-2 pr-6 py-1 rounded-lg bg-slate-900/95 border border-slate-800 hover:border-slate-700 text-[11px] sm:text-xs font-medium text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 truncate transition-colors"
              >
                {othelloState.shapeId === 'custom' && (
                  <option value="custom">
                    {dict.othelloShapeCustom} ({othelloPlayableCount})
                  </option>
                )}
                <option value="standard">{dict.othelloShapeStandard}</option>
                <option value="cross">{dict.othelloShapeCross}</option>
                <option value="octagon">{dict.othelloShapeOctagon}</option>
                <option value="mini6">{dict.othelloShapeMini6}</option>
                <option value="donut">{dict.othelloShapeDonut}</option>
              </select>

              {/* Othello My Side Switcher (Compact on Mobile -> 2-row header <= 125px) */}
              <div
                className="min-h-11 lg:min-h-9 flex items-center rounded-lg bg-slate-900/95 border border-slate-800 p-0.5 shrink-0"
                role="group"
                aria-label={dict.mySideLabel}
              >
                <span className="hidden xl:inline text-[11px] font-medium text-slate-400 px-2 select-none whitespace-nowrap">
                  {dict.mySideLabel}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    othelloDispatch({ type: 'SET_MY_SIDE', side: 'black' })
                  }
                  data-testid="othello-side-black"
                  className={`min-h-11 sm:min-h-8 lg:min-h-7 px-1.5 sm:px-2.5 rounded-md text-xs font-semibold flex items-center gap-1 sm:gap-1.5 transition-all whitespace-nowrap ${
                    othelloState.mySide === 'black'
                      ? 'bg-slate-700/90 border border-slate-400/65 text-slate-50 shadow-sm'
                      : 'border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-950 ring-1 ring-slate-300/80 shrink-0" />
                  <span className="sm:hidden">{dict.othelloBlackShort}</span>
                  <span className="hidden sm:inline">{dict.othelloBlackFirst}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    othelloDispatch({ type: 'SET_MY_SIDE', side: 'white' })
                  }
                  data-testid="othello-side-white"
                  className={`min-h-11 sm:min-h-8 lg:min-h-7 px-1.5 sm:px-2.5 rounded-md text-xs font-semibold flex items-center gap-1 sm:gap-1.5 transition-all whitespace-nowrap ${
                    othelloState.mySide === 'white'
                      ? 'bg-slate-100/95 border border-slate-300 text-slate-950 shadow-sm'
                      : 'border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-100 ring-1 ring-slate-500 shrink-0" />
                  <span>{dict.othelloWhite}</span>
                </button>
              </div>

              {/* Live Disc Counter (Black X : White Y) + Empty Counter + EXACT Badge */}
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <div
                  className="min-h-11 lg:min-h-9 px-1.5 sm:px-3 rounded-lg bg-slate-900/95 border border-slate-800 flex items-center gap-1 sm:gap-2 text-xs font-mono tabular-nums font-bold"
                  data-testid="othello-disc-counter"
                >
                  <span className="flex items-center gap-1 text-slate-100">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-950 ring-1 ring-slate-300/80 shrink-0" />
                    <span className="hidden sm:inline">{dict.othelloBlackShort}</span>
                    <span className="text-emerald-300">{othelloCounts.black}</span>
                  </span>
                  <span className="text-slate-600">:</span>
                  <span className="flex items-center gap-1 text-slate-100">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-100 ring-1 ring-slate-400 shrink-0" />
                    <span className="hidden sm:inline">{dict.othelloWhiteShort}</span>
                    <span className="text-slate-200">{othelloCounts.white}</span>
                  </span>
                </div>

                <div
                  className="min-h-11 lg:min-h-9 px-1.5 sm:px-2.5 rounded-lg bg-slate-900/95 border border-slate-800 flex items-center gap-1 text-xs font-mono tabular-nums text-slate-300 whitespace-nowrap"
                  data-testid="othello-empty-counter"
                >
                  <span className="text-slate-400 font-sans text-[10px] sm:text-[11px]">
                    {dict.othelloEmptyLabel}
                  </span>
                  <span className="font-bold text-slate-100">
                    {othelloCounts.empty}
                  </span>
                </div>

                {othelloExactActive && (
                  <span
                    className="hidden sm:flex min-h-9 px-2 rounded-lg bg-emerald-500/20 border border-emerald-400/65 text-emerald-200 text-[11px] font-mono font-bold items-center gap-1 whitespace-nowrap"
                    data-testid="othello-topbar-exact"
                  >
                    <Sparkles className="w-3 h-3" strokeWidth={2} />
                    <span>{dict.othelloExactBadge}</span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Right Controls: Theme (Mobile Cycle + Desktop Select) & Bilingual TH/EN Switch */}
          <div className="flex items-center gap-1.5 order-2 lg:order-3 shrink-0">
            <button
              type="button"
              onClick={handleCycleTheme}
              title={`${dict.themeLabel}: ${locale === 'th' ? theme.nameTh : theme.nameEn}`}
              aria-label={dict.themeLabel}
              data-testid="mobile-theme-cycle"
              className="sm:hidden min-h-11 min-w-11 px-2 rounded-lg bg-slate-900/95 border border-slate-800 hover:border-slate-700 active:scale-[0.97] text-slate-200 flex items-center justify-center gap-1 transition-all shrink-0"
            >
              <Palette className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
              <span
                className="w-2.5 h-2.5 rounded-full ring-1 ring-white/40 shrink-0"
                style={{ backgroundColor: theme.darkSquare }}
              />
            </button>

            <div className="relative hidden sm:flex items-center">
              <Palette
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none"
                strokeWidth={1.75}
              />
              <select
                value={themeId}
                onChange={(e) => setThemeId(e.target.value as BoardThemeId)}
                aria-label={dict.themeLabel}
                data-testid="theme-select"
                className="min-h-9 pl-7 pr-2.5 py-1 rounded-lg bg-slate-900/95 border border-slate-800 hover:border-slate-700 text-xs font-medium text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 transition-colors"
              >
                {Object.values(BOARD_THEMES).map((t) => (
                  <option key={t.id} value={t.id}>
                    {locale === 'th' ? t.nameTh : t.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setLocale((l) => (l === 'th' ? 'en' : 'th'))}
              data-testid="language-toggle"
              className="min-h-11 min-w-11 lg:min-h-9 lg:min-w-0 px-2.5 rounded-lg bg-slate-900/95 border border-slate-800 hover:border-slate-700 hover:bg-slate-800/70 active:scale-[0.98] text-xs font-mono font-bold text-slate-100 flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.75} />
              <span>{locale === 'th' ? 'TH' : 'EN'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Studio Grid: Checkers vs Othello */}
      {activeGame === 'othello' ? (
        <OthelloWorkspace
          isActive={activeGame === 'othello'}
          state={othelloState}
          dispatch={othelloDispatch}
          preset={othelloPreset}
          onPresetChange={setOthelloPreset}
          theme={theme}
          dict={dict}
        />
      ) : (
      <main className="flex-1 min-h-0 max-w-[1600px] w-full mx-auto px-3 sm:px-5 py-3 grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:gap-5 items-stretch">
        {/* Left Stage: Contextual Strip + EvalBar + CheckersBoard */}
        <section className="lg:col-span-7 flex flex-col items-center justify-center min-h-0 gap-2.5">
          {/* Contextual Strip: PV Preview OR Multi-Jump Chain OR Setup Mode Palette */}
          {isPreviewingPv && pvPreviewState ? (
            <div
              className="w-full max-w-[660px] flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/45 text-amber-100 text-xs"
              data-testid="pv-preview-banner"
            >
              <div className="flex items-center gap-2 font-medium">
                <Eye className="w-4 h-4 text-amber-300 shrink-0" strokeWidth={1.75} />
                <span>{dict.pvPreviewBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => dispatch({ type: 'SET_PV_PREVIEW', index: null })}
                data-testid="exit-pv-preview"
                className="min-h-9 px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition-colors"
              >
                {dict.exitPreview}
              </button>
            </div>
          ) : isMidChain ? (
            <div
              className="w-full max-w-[660px] flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/45 text-emerald-100 text-xs"
              data-testid="multi-jump-banner"
            >
              <div className="space-y-0.5">
                <div className="font-semibold">{dict.multiJumpBanner}</div>
                {chainTargets.canStopHereMove && (
                  <div className="text-[11px] text-emerald-200/80">
                    {dict.multiJumpOptionalStopHint}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {chainTargets.canStopHereMove && (
                  <button
                    type="button"
                    onClick={() => {
                      if (chainTargets.canStopHereMove) {
                        handleExecuteMove(chainTargets.canStopHereMove, false);
                      }
                    }}
                    className="min-h-9 px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition-colors"
                  >
                    {dict.finishJumpHere}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    dispatch({ type: 'SET_CHAIN_STATE', chainState: null })
                  }
                  className="min-h-9 px-2.5 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium transition-colors"
                >
                  {dict.cancelChain}
                </button>
              </div>
            </div>
          ) : state.isSetupMode ? (
            <div
              className="w-full max-w-[660px] p-2 rounded-xl bg-slate-900/95 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-2"
              data-testid="setup-palette-bar"
            >
              {/* Fast Piece Palette */}
              <div className="flex items-center gap-1 flex-wrap">
                {(
                  [
                    { id: 'red_man', piece: 1, label: dict.redMan },
                    { id: 'red_king', piece: 2, label: dict.redKing },
                    { id: 'black_man', piece: -1, label: dict.blackMan },
                    { id: 'black_king', piece: -2, label: dict.blackKing },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      dispatch({ type: 'SET_EDITOR_TOOL', tool: item.id })
                    }
                    title={item.label}
                    data-testid={`palette-${item.id}`}
                    className={`min-h-11 min-w-11 lg:min-h-9 lg:min-w-9 p-1.5 rounded-lg border flex items-center justify-center transition-colors ${
                      state.editorTool === item.id
                        ? 'bg-emerald-500/20 border-emerald-400 ring-1 ring-emerald-400/50'
                        : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <PieceSvg piece={item.piece} className="w-5 h-5" />
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    dispatch({ type: 'SET_EDITOR_TOOL', tool: 'eraser' as EditorTool })
                  }
                  title={dict.eraser}
                  data-testid="palette-eraser"
                  className={`min-h-11 min-w-11 lg:min-h-9 lg:min-w-9 p-1.5 rounded-lg border flex items-center justify-center transition-colors ${
                    state.editorTool === 'eraser'
                      ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <Eraser className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>

              {/* Side-to-Move + Clear + Reset Default + Exit Setup */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <div className="flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5">
                  <button
                    type="button"
                    onClick={() => handleSetTurn('red')}
                    className={`min-h-9 lg:min-h-7 px-2 rounded-md text-[11px] font-semibold transition-colors ${
                      state.turn === 'red'
                        ? 'bg-red-600/30 text-red-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {dict.redTurn}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetTurn('black')}
                    className={`min-h-9 lg:min-h-7 px-2 rounded-md text-[11px] font-semibold transition-colors ${
                      state.turn === 'black'
                        ? 'bg-slate-700 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {dict.blackTurn}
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
          ) : null}

          {/* Centerpiece Board + Animated Vertical Evaluation Bar */}
          <div className="flex items-stretch justify-center gap-2 sm:gap-3.5 max-w-full">
            <EvalBar
              score={effectiveSearchResult?.score ?? null}
              turn={state.turn}
              mateIn={effectiveSearchResult?.mateIn}
              flipped={state.flipped}
              dict={dict}
            />
            <CheckersBoard
              board={displayedBoard}
              turn={displayedTurn}
              rule={state.rule}
              theme={theme}
              flipped={state.flipped}
              coordMode={coordMode}
              isSetupMode={state.isSetupMode}
              editorTool={state.editorTool}
              legalMoves={legalMoves}
              chainState={state.chainState}
              bestMove={effectiveSearchResult?.bestMove ?? null}
              expectedReplyMove={expectedReplyMove}
              candidatePreviewMove={state.candidatePreviewMove}
              lastMove={displayedLastMove}
              lastMoveWasDragged={state.lastMoveWasDragged}
              positionEpoch={state.positionEpoch}
              isPreviewingPv={isPreviewingPv}
              onSelectOrigin={handleSelectOrigin}
              onAttemptTarget={handleAttemptTarget}
              onApplySetupBoard={handleApplySetupBoard}
            />
          </div>
        </section>

        {/* Right-Hand Tactical Panel: 3 Structured Cards */}
        <aside className="lg:col-span-5 flex flex-col gap-3 min-h-0 lg:h-full lg:overflow-hidden">
          {/* CARD 1: Turn & Action Banner */}
          <div
            data-testid="turn-action-banner"
            className={`shrink-0 rounded-xl border p-3.5 shadow-lg shadow-black/25 backdrop-blur-sm transition-colors ${
              state.isSetupMode
                ? 'border-sky-500/45 bg-sky-950/30'
                : legalMoves.length === 0
                ? 'border-rose-500/45 bg-rose-950/30'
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
                      {dict.setupModeBannerDesc}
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
            ) : legalMoves.length === 0 ? (
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-500/20 border border-rose-500/40 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-4 h-4 text-rose-300" strokeWidth={1.75} />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-rose-200">
                    {dict.noLegalMoves} ({state.turn === 'red' ? dict.redTurn : dict.blackTurn})
                  </div>
                  <p className="text-[11px] text-rose-100/75 mt-0.5 leading-snug">
                    {dict.gameOverNoMovesDesc}
                  </p>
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
                      {dict.opponentTurnManualTitle}
                    </div>
                    <p className="text-[11px] text-amber-100/75 mt-0.5 leading-snug">
                      {dict.opponentTurnManualDesc}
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
                        state.rule,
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
                      {effectiveSearchResult?.bestMove
                        ? dict.yourTurnReadyDesc
                        : dict.yourTurnIdleDesc}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border shrink-0 ${
                    state.turn === 'red'
                      ? 'bg-red-500/20 border-red-500/40 text-red-200'
                      : 'bg-slate-800 border-slate-600 text-slate-200'
                  }`}
                >
                  {state.turn === 'red' ? dict.redTurn : dict.blackTurn}
                </span>
              </div>
            )}
          </div>

          {/* CARD 2: Engine Telemetry & PV Card */}
          <div
            className="shrink-0 rounded-xl border border-slate-800/90 bg-[#0f1623]/90 shadow-lg shadow-black/25 backdrop-blur-sm p-3.5 space-y-3"
            data-testid="telemetry-pv-card"
          >
            {/* Best Move Header + Engine Status Controls */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold tracking-wide text-slate-400 whitespace-nowrap">
                    {dict.bestMove}
                  </span>
                  {expectedReplyMove && (
                    <span className="text-[11px] font-mono tabular-nums text-sky-300/95 bg-sky-500/10 border border-sky-500/30 px-1.5 py-0.5 rounded-md whitespace-nowrap">
                      {dict.expectedReply}:{' '}
                      {formatMoveNotation(expectedReplyMove, state.rule.boardSize)}
                    </span>
                  )}
                </div>

                <div className="mt-0.5 flex items-center gap-2 flex-wrap">
                  <span
                    className="text-lg sm:text-xl font-mono tabular-nums font-bold tracking-tight text-emerald-400"
                    data-testid="best-move-readout"
                  >
                    {isOpponentManualTurn || state.isSetupMode
                      ? '--'
                      : effectiveSearchResult?.bestMove
                      ? formatMoveNotation(
                          effectiveSearchResult.bestMove,
                          state.rule.boardSize
                        )
                      : legalMoves.length === 0
                      ? dict.noLegalMoves
                      : state.isSearching
                      ? dict.calculating
                      : '--'}
                  </span>

                  {effectiveSearchResult?.bestMove &&
                    effectiveSearchResult.bestMove.captures.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-200 text-[11px] font-mono tabular-nums font-semibold whitespace-nowrap">
                        {dict.captureCount}{' '}
                        {effectiveSearchResult.bestMove.captures.length}
                      </span>
                    )}

                  {effectiveSearchResult?.bestMove?.promotes && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-200 text-[11px] font-semibold whitespace-nowrap">
                      {dict.promotesBadge}
                    </span>
                  )}
                </div>
              </div>

              {/* Engine Backend & Auto-Solve Pills */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAutoSolve((v) => !v)}
                  title={dict.autoSolve}
                  className={`min-h-11 min-w-11 sm:min-h-8 sm:min-w-0 px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition-all active:scale-[0.97] whitespace-nowrap ${
                    autoSolve
                      ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
                      : 'bg-slate-950/90 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Zap className="w-3 h-3 shrink-0" strokeWidth={1.85} />
                  <span className="hidden sm:inline">{dict.autoSolve}</span>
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
                  className={`min-h-11 sm:min-h-8 px-2.5 sm:px-2 py-1 rounded-lg border text-[11px] font-mono font-semibold flex items-center justify-center gap-1 transition-all active:scale-[0.97] whitespace-nowrap ${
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
                <div className="text-[10px] font-medium text-slate-400 whitespace-nowrap">{dict.eval}</div>
                <div
                  className="text-xs sm:text-sm font-mono tabular-nums font-bold text-slate-100 mt-0.5"
                  data-testid="telemetry-score"
                >
                  {effectiveSearchResult
                    ? formatScoreText(
                        effectiveSearchResult.score,
                        effectiveSearchResult.mateIn
                      )
                    : '--'}
                </div>
              </div>
              <div className="bg-[#090d14]/90 rounded-lg px-2.5 py-1.5 border border-slate-800/80">
                <div className="text-[10px] font-medium text-slate-400 whitespace-nowrap">{dict.depth}</div>
                <div
                  className="text-xs sm:text-sm font-mono tabular-nums font-bold text-slate-100 mt-0.5"
                  data-testid="telemetry-depth"
                >
                  {effectiveSearchResult ? `d${effectiveSearchResult.depth}` : '--'}
                </div>
              </div>
              <div className="bg-[#090d14]/90 rounded-lg px-2.5 py-1.5 border border-slate-800/80">
                <div className="text-[10px] font-medium text-slate-400 whitespace-nowrap">{dict.speed}</div>
                <div
                  className="text-xs sm:text-sm font-mono tabular-nums font-bold text-slate-100 mt-0.5"
                  data-testid="telemetry-speed"
                >
                  {effectiveSearchResult
                    ? `${Math.max(1, Math.round(effectiveSearchResult.nps / 1000))} kN/s`
                    : '--'}
                </div>
              </div>
              <div className="bg-[#090d14]/90 rounded-lg px-2.5 py-1.5 border border-slate-800/80">
                <div className="text-[10px] font-medium text-slate-400 whitespace-nowrap">{dict.time}</div>
                <div className="text-xs sm:text-sm font-mono tabular-nums font-bold text-slate-100 mt-0.5">
                  {effectiveSearchResult ? `${effectiveSearchResult.timeMs}ms` : '--'}
                </div>
              </div>
            </div>

            {/* Prominent One-Click Apply Best Move + Calculate/Stop Action Row */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canApplyBestMove}
                onClick={handleApplyBestMove}
                data-testid="apply-best-move-btn"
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
                  disabled={state.isSetupMode || isMidChain || legalMoves.length === 0}
                  onClick={() => {
                    if (isOpponentManualTurn) {
                      dispatch({ type: 'ENABLE_OPPONENT_PEEK' });
                      if (!autoSolve) {
                        runSearch(
                          state.board,
                          state.turn,
                          state.rule,
                          state.positionEpoch
                        );
                      }
                    } else {
                      runSearch(
                        state.board,
                        state.turn,
                        state.rule,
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

            {/* Search Depth / Time Preset Strip */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="grid grid-cols-4 gap-1 flex-1">
                {(
                  [
                    { id: 'fast', label: dict.fast },
                    { id: 'deep', label: dict.deep },
                    { id: 'ultra', label: dict.ultra },
                    { id: 'fixed', label: dict.fixedDepth },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSearchPreset(p.id)}
                    className={`min-h-11 sm:min-h-8 py-1 px-1.5 rounded-lg text-[11px] font-semibold border transition-all whitespace-nowrap ${
                      searchPreset === p.id
                        ? 'bg-emerald-600/20 border-emerald-500/60 text-emerald-200'
                        : 'bg-[#090d14]/85 border-slate-800/85 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              {searchPreset === 'fixed' && (
                <div className="flex items-center gap-2 pl-1">
                  <input
                    type="range"
                    min={4}
                    max={16}
                    value={fixedDepth}
                    onChange={(e) => setFixedDepth(Number(e.target.value))}
                    aria-label={dict.fixedDepth}
                    className="w-20 accent-emerald-500"
                  />
                  <span className="text-xs font-mono tabular-nums font-bold text-emerald-400 w-7">
                    d{fixedDepth}
                  </span>
                </div>
              )}
            </div>

            {/* Interactive Principal Variation (PV) Line Strip */}
            {effectiveSearchResult && effectiveSearchResult.pv.length > 0 && (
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
                  data-testid="pv-line-strip"
                >
                  {effectiveSearchResult.pv.slice(0, 10).map((m, idx) => {
                    const isSelectedPv = pvPreviewState?.stepIndex === idx;
                    return (
                      <button
                        key={`pv-${idx}`}
                        type="button"
                        data-testid={`pv-move-${idx}`}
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
                        {idx + 1}. {formatMoveNotation(m, state.rule.boardSize)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Compact Alternative Candidate Moves */}
            {effectiveSearchResult && effectiveSearchResult.topMoves.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
                {effectiveSearchResult.topMoves.slice(1, 3).map((cand, idx) => (
                  <button
                    key={`${cand.notation}-${idx}`}
                    type="button"
                    disabled={isPreviewingPv || state.isSetupMode}
                    onMouseEnter={() =>
                      dispatch({ type: 'SET_CANDIDATE_PREVIEW', move: cand.move })
                    }
                    onMouseLeave={() =>
                      dispatch({ type: 'SET_CANDIDATE_PREVIEW', move: null })
                    }
                    onClick={() => handleExecuteMove(cand.move, false)}
                    className="min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg bg-[#090d14]/90 hover:bg-slate-800/80 border border-slate-800 hover:border-amber-500/45 text-[11px] font-mono tabular-nums text-slate-300 flex items-center gap-2 shrink-0 whitespace-nowrap transition-all disabled:opacity-40"
                  >
                    <span className="text-slate-500 font-bold">#{idx + 2}</span>
                    <span className="font-semibold text-slate-200">
                      {cand.notation}
                    </span>
                    <span className="text-slate-400">
                      {formatScoreText(cand.score)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* CARD 3: Board Controls & Scrollable Move History Card */}
          <div
            className="flex-1 min-h-[210px] rounded-xl border border-slate-800/90 bg-[#0f1623]/90 shadow-lg shadow-black/25 backdrop-blur-sm p-3.5 flex flex-col gap-3 overflow-hidden"
            data-testid="controls-history-card"
          >
            {/* Touch-Safe Board Controls Row */}
            <div className="shrink-0 grid grid-cols-4 sm:grid-cols-7 gap-1">
              <button
                type="button"
                disabled={state.historyIdx <= 0}
                onClick={handleUndo}
                title={`${dict.undo} (Ctrl+Z)`}
                data-testid="undo-btn"
                className="min-h-11 lg:min-h-9 px-1 rounded-lg bg-[#090d14]/90 hover:bg-slate-800/85 active:scale-[0.97] disabled:opacity-35 disabled:pointer-events-none border border-slate-800/90 text-slate-200 text-[11px] leading-tight font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all whitespace-nowrap"
              >
                <Undo2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>{dict.undo}</span>
              </button>

              <button
                type="button"
                disabled={state.historyIdx >= state.history.length - 1}
                onClick={handleRedo}
                title={`${dict.redo} (Ctrl+Y)`}
                data-testid="redo-btn"
                className="min-h-11 lg:min-h-9 px-1 rounded-lg bg-[#090d14]/90 hover:bg-slate-800/85 active:scale-[0.97] disabled:opacity-35 disabled:pointer-events-none border border-slate-800/90 text-slate-200 text-[11px] leading-tight font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all whitespace-nowrap"
              >
                <Redo2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>{dict.redo}</span>
              </button>

              <button
                type="button"
                onClick={() => dispatch({ type: 'FLIP_BOARD' })}
                title={`${dict.flipBoard} (F)`}
                data-testid="flip-btn"
                className="min-h-11 lg:min-h-9 px-1 rounded-lg bg-[#090d14]/90 hover:bg-slate-800/85 active:scale-[0.97] border border-slate-800/90 text-slate-200 text-[11px] leading-tight font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all whitespace-nowrap"
              >
                <ArrowUpDown className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>{dict.flipBoard}</span>
              </button>

              <button
                type="button"
                onClick={cycleCoordMode}
                title={dict.coordsToggle}
                data-testid="coords-btn"
                className="min-h-11 lg:min-h-9 px-1 rounded-lg bg-[#090d14]/90 hover:bg-slate-800/85 active:scale-[0.97] border border-slate-800/90 text-slate-200 text-[11px] leading-tight font-mono font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all whitespace-nowrap"
              >
                <Hash className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
                <span>{coordBadgeText}</span>
              </button>

              <button
                type="button"
                onClick={handleResetBoard}
                title={dict.resetBoard}
                data-testid="reset-btn"
                className="min-h-11 lg:min-h-9 px-1 rounded-lg bg-[#090d14]/90 hover:bg-slate-800/85 active:scale-[0.97] border border-slate-800/90 text-slate-200 text-[11px] leading-tight font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>{dict.resetBoard}</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleSetupMode()}
                title={dict.setupMode}
                data-testid="setup-mode-toggle"
                className={`min-h-11 lg:min-h-9 px-1 rounded-lg border text-[11px] leading-tight font-semibold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all active:scale-[0.97] whitespace-nowrap ${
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
                className="min-h-11 lg:min-h-9 px-1 rounded-lg bg-[#090d14]/90 hover:bg-slate-800/85 active:scale-[0.97] border border-slate-800/90 text-slate-200 text-[11px] leading-tight font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all col-span-2 sm:col-span-1 whitespace-nowrap"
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
                    const movedSide =
                      idx === 0 ? null : oppositeColor(entry.turn);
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
                          {movedSide && (
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                movedSide === 'red'
                                  ? 'bg-red-500'
                                  : 'bg-slate-500'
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
      )}

      {isCustomRulesOpen && activeGame === 'checkers' && (
        <CustomRulesModal
          isOpen={isCustomRulesOpen}
          rule={state.rule}
          dict={dict}
          onClose={() => setIsCustomRulesOpen(false)}
          onApply={handleApplyCustomRules}
        />
      )}
    </div>
  );
}

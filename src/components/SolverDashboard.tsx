'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  Cpu,
  Eraser,
  Globe,
  Hand,
  Hash,
  Layers,
  Lock,
  MousePointer2,
  Palette,
  Play,
  Redo2,
  RotateCcw,
  Server,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Target,
  Trash2,
  Undo2,
  Unlock,
  Zap,
} from 'lucide-react';
import {
  applyMove,
  cloneBoard,
  createInitialBoard,
  formatMoveNotation,
  generateLegalMoves,
} from '@/engine/board';
import { getRulePreset, RULE_PRESETS } from '@/engine/rules';
import { MATE_SCORE } from '@/engine/search';
import { Color, Move, oppositeColor, RuleConfig, SearchResult } from '@/engine/types';
import { DICTIONARIES, Locale } from '@/lib/i18n';
import { deserializeStateFromSearchParams, serializeStateToQuery } from '@/lib/share';
import { BOARD_THEMES, BoardThemeId } from '@/lib/themes';
import type { WorkerRequest, WorkerResponse } from '@/workers/engine.worker';
import { CheckersBoard, CoordMode, EditorTool } from './CheckersBoard';
import { CustomRulesModal } from './CustomRulesModal';
import { EvalBar } from './EvalBar';
import { PieceSvg } from './PieceSvg';

interface HistoryEntry {
  board: Int8Array;
  turn: Color;
  move: Move | null;
  notation: string;
}

type SearchPreset = 'fast' | 'deep' | 'ultra' | 'fixed';
type StrategySideMode = 'red' | 'black' | 'both';

export function SolverDashboard() {
  const [locale, setLocale] = useState<Locale>('th');
  const dict = DICTIONARIES[locale];

  const [themeId, setThemeId] = useState<BoardThemeId>('emerald');
  const theme = BOARD_THEMES[themeId];

  const [rule, setRule] = useState<RuleConfig>(() => getRulePreset('thai'));
  const [board, setBoard] = useState<Int8Array>(() =>
    createInitialBoard(getRulePreset('thai'))
  );
  const [turn, setTurn] = useState<Color>(() => getRulePreset('thai').firstMoveColor);
  const [lockTurn, setLockTurn] = useState(false);

  const [history, setHistory] = useState<HistoryEntry[]>(() => {
    const r = getRulePreset('thai');
    return [
      {
        board: createInitialBoard(r),
        turn: r.firstMoveColor,
        move: null,
        notation: '',
      },
    ];
  });
  const [historyIdx, setHistoryIdx] = useState(0);

  const [flipped, setFlipped] = useState(false);
  const [coordMode, setCoordMode] = useState<CoordMode>('algebraic');
  const [editorTool, setEditorTool] = useState<EditorTool>('move');

  const [autoSolve, setAutoSolve] = useState(true);
  const [strategySide, setStrategySide] = useState<StrategySideMode>('both');
  const [manualOpponentAnalysis, setManualOpponentAnalysis] = useState(false);
  const [useApiMode, setUseApiMode] = useState(false);
  const [searchPreset, setSearchPreset] = useState<SearchPreset>('deep');
  const [fixedDepth, setFixedDepth] = useState(10);

  const [isSearching, setIsSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [previewMove, setPreviewMove] = useState<Move | null>(null);
  const [pvPreviewIndex, setPvPreviewIndex] = useState<number | null>(null);

  const [isCustomRulesOpen, setIsCustomRulesOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const workerRef = useRef<Worker | null>(null);
  const searchIdRef = useRef(0);
  const abortCtrlRef = useRef<AbortController | null>(null);

  // Restore shared URL state on mount if present
  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.search) return;
    const restored = deserializeStateFromSearchParams(window.location.search);
    if (!restored) return;
    const t = setTimeout(() => {
      setRule(restored.rule);
      setBoard(restored.board);
      setTurn(restored.turn);
      setHistory([
        {
          board: cloneBoard(restored.board),
          turn: restored.turn,
          move: null,
          notation: '',
        },
      ]);
      setHistoryIdx(0);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const stopSearch = useCallback(() => {
    searchIdRef.current++;
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    if (abortCtrlRef.current) {
      abortCtrlRef.current.abort();
      abortCtrlRef.current = null;
    }
    setIsSearching(false);
  }, []);

  useEffect(() => {
    return () => {
      if (workerRef.current) workerRef.current.terminate();
      if (abortCtrlRef.current) abortCtrlRef.current.abort();
    };
  }, []);

  const runSearch = useCallback(
    async (targetBoard: Int8Array, targetTurn: Color, targetRule: RuleConfig) => {
      stopSearch();
      const id = ++searchIdRef.current;
      setIsSearching(true);
      setPvPreviewIndex(null);

      const maxTimeMs =
        searchPreset === 'fast'
          ? 1500
          : searchPreset === 'deep'
          ? 3500
          : searchPreset === 'ultra'
          ? 8000
          : 5000;
      const maxDepth = searchPreset === 'fixed' ? fixedDepth : 16;

      if (useApiMode || typeof window === 'undefined' || typeof Worker === 'undefined') {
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
          if (searchIdRef.current === id) {
            setSearchResult(data);
            setIsSearching(false);
          }
        } catch {
          if (searchIdRef.current === id) {
            setIsSearching(false);
          }
        }
        return;
      }

      // Client-side Web Worker with live depth streaming
      const worker = new Worker(
        new URL('../workers/engine.worker.ts', import.meta.url),
        { type: 'module' }
      );
      workerRef.current = worker;

      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        if (searchIdRef.current !== id) return;
        const msg = event.data;
        if (msg.type === 'progress' && msg.result) {
          setSearchResult(msg.result);
        } else if (msg.type === 'result' && msg.result) {
          setSearchResult(msg.result);
          setIsSearching(false);
        } else if (msg.type === 'error') {
          setIsSearching(false);
        }
      };

      worker.onerror = () => {
        if (searchIdRef.current === id) {
          setIsSearching(false);
        }
      };

      const req: WorkerRequest = {
        type: 'search',
        id,
        board: Array.from(targetBoard),
        turn: targetTurn,
        ruleConfig: targetRule,
        maxTimeMs,
        maxDepth,
      };
      worker.postMessage(req);
    },
    [fixedDepth, searchPreset, stopSearch, useApiMode]
  );

  const isOpponentTurn = strategySide !== 'both' && turn !== strategySide;
  const isMySideTurn = strategySide !== 'both' && turn === strategySide;

  // Trigger Live Auto-Solve when board/turn/rule changes (skip on opponent's manual turn)
  useEffect(() => {
    if (!autoSolve) return;
    if (strategySide !== 'both' && turn !== strategySide) {
      const cancelTimer = setTimeout(() => {
        stopSearch();
      }, 0);
      return () => clearTimeout(cancelTimer);
    }
    const timer = setTimeout(() => {
      runSearch(board, turn, rule);
    }, 120);
    return () => clearTimeout(timer);
  }, [autoSolve, board, turn, rule, strategySide, runSearch, stopSearch]);

  const legalMoves = useMemo(
    () => generateLegalMoves(board, turn, rule),
    [board, turn, rule]
  );

  const pushHistory = useCallback(
    (nextBoard: Int8Array, nextTurn: Color, move: Move | null, notation: string) => {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        return [
          ...sliced,
          { board: cloneBoard(nextBoard), turn: nextTurn, move, notation },
        ];
      });
      setHistoryIdx((idx) => idx + 1);
    },
    [historyIdx]
  );

  const handleExecuteMove = useCallback(
    (move: Move) => {
      setPvPreviewIndex(null);
      setPreviewMove(null);
      setManualOpponentAnalysis(false);
      setSearchResult(null);
      const nextBoard = applyMove(board, move);
      const nextTurn =
        strategySide === 'both' && lockTurn ? turn : oppositeColor(turn);
      const notation = formatMoveNotation(move, rule.boardSize);
      setBoard(nextBoard);
      setTurn(nextTurn);
      pushHistory(nextBoard, nextTurn, move, notation);
    },
    [board, lockTurn, pushHistory, rule, strategySide, turn]
  );

  const handleEditSquare = useCallback(
    (sq: number, piece: number) => {
      setPvPreviewIndex(null);
      setPreviewMove(null);
      setManualOpponentAnalysis(false);
      setSearchResult(null);
      const nextBoard = cloneBoard(board);
      nextBoard[sq] = piece;
      setBoard(nextBoard);
      pushHistory(nextBoard, turn, null, 'Edit');
    },
    [board, pushHistory, turn]
  );

  const handleUndo = () => {
    if (historyIdx <= 0) return;
    setPvPreviewIndex(null);
    setPreviewMove(null);
    setManualOpponentAnalysis(false);
    setSearchResult(null);
    const entry = history[historyIdx - 1];
    setBoard(cloneBoard(entry.board));
    setTurn(entry.turn);
    setHistoryIdx(historyIdx - 1);
  };

  const handleRedo = () => {
    if (historyIdx >= history.length - 1) return;
    setPvPreviewIndex(null);
    setPreviewMove(null);
    setManualOpponentAnalysis(false);
    setSearchResult(null);
    const entry = history[historyIdx + 1];
    setBoard(cloneBoard(entry.board));
    setTurn(entry.turn);
    setHistoryIdx(historyIdx + 1);
  };

  const handleResetBoard = () => {
    setPvPreviewIndex(null);
    setPreviewMove(null);
    setManualOpponentAnalysis(false);
    setSearchResult(null);
    const fresh = createInitialBoard(rule);
    setBoard(fresh);
    setTurn(rule.firstMoveColor);
    setHistory([
      {
        board: cloneBoard(fresh),
        turn: rule.firstMoveColor,
        move: null,
        notation: '',
      },
    ]);
    setHistoryIdx(0);
  };

  const handleClearBoard = () => {
    setPvPreviewIndex(null);
    setPreviewMove(null);
    setManualOpponentAnalysis(false);
    setSearchResult(null);
    const empty = new Int8Array(rule.boardSize * rule.boardSize);
    setBoard(empty);
    pushHistory(empty, turn, null, 'Clear');
  };

  const handlePresetChange = (presetId: string) => {
    const nextRule = getRulePreset(presetId);
    setPvPreviewIndex(null);
    setPreviewMove(null);
    setManualOpponentAnalysis(false);
    setSearchResult(null);
    setRule(nextRule);
    const fresh = createInitialBoard(nextRule);
    setBoard(fresh);
    setTurn(nextRule.firstMoveColor);
    setHistory([
      {
        board: cloneBoard(fresh),
        turn: nextRule.firstMoveColor,
        move: null,
        notation: '',
      },
    ]);
    setHistoryIdx(0);
  };

  const handleStrategySideChange = (mode: StrategySideMode) => {
    setStrategySide(mode);
    setManualOpponentAnalysis(false);
    setPvPreviewIndex(null);
    setPreviewMove(null);
    if (mode === 'black') {
      setFlipped(true);
      setLockTurn(false);
    } else if (mode === 'red') {
      setFlipped(false);
      setLockTurn(false);
    }
    if (mode !== 'both' && turn !== mode) {
      stopSearch();
      setSearchResult(null);
    }
  };

  const handleToggleForcedCapture = () => {
    setPvPreviewIndex(null);
    setPreviewMove(null);
    setRule((prev) => ({
      ...prev,
      forcedCapture: !prev.forcedCapture,
    }));
  };

  const handleApplyCustomRules = (updated: RuleConfig) => {
    setPvPreviewIndex(null);
    setPreviewMove(null);
    const sizeChanged = updated.boardSize !== rule.boardSize;
    setRule(updated);
    if (sizeChanged) {
      const fresh = createInitialBoard(updated);
      setBoard(fresh);
      setTurn(updated.firstMoveColor);
      setHistory([
        {
          board: cloneBoard(fresh),
          turn: updated.firstMoveColor,
          move: null,
          notation: '',
        },
      ]);
      setHistoryIdx(0);
    }
  };

  const handleCopyShareLink = async () => {
    if (typeof window === 'undefined') return;
    const qs = serializeStateToQuery(board, turn, rule);
    const url = `${window.location.origin}${window.location.pathname}?${qs}`;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      }
      window.history.replaceState(null, '', `?${qs}`);
    } catch {
      window.history.replaceState(null, '', `?${qs}`);
    }
  };

  // Compute PV preview board if user clicked a move in the PV line
  const pvPreviewState = useMemo(() => {
    if (pvPreviewIndex === null || !searchResult?.pv.length) return null;
    let simBoard = cloneBoard(board);
    let simTurn = turn;
    let lastM: Move | null = null;
    for (let i = 0; i <= pvPreviewIndex && i < searchResult.pv.length; i++) {
      lastM = searchResult.pv[i];
      simBoard = applyMove(simBoard, lastM);
      simTurn = oppositeColor(simTurn);
    }
    return { board: simBoard, turn: simTurn, lastMove: lastM };
  }, [board, pvPreviewIndex, searchResult, turn]);

  const displayedBoard = pvPreviewState ? pvPreviewState.board : board;
  const displayedTurn = pvPreviewState ? pvPreviewState.turn : turn;
  const displayedLastMove = pvPreviewState
    ? pvPreviewState.lastMove
    : history[historyIdx]?.move ?? null;

  const formatScoreText = (score: number, mateIn?: number) => {
    if (Math.abs(score) >= MATE_SCORE - 1000 && mateIn !== undefined) {
      return `${score > 0 ? dict.winIn : dict.lossIn} ${mateIn}`;
    }
    const val = score / 100;
    return `${val > 0 ? '+' : ''}${val.toFixed(2)}`;
  };

  const cycleCoordMode = () => {
    setCoordMode((prev) =>
      prev === 'algebraic' ? 'pdn' : prev === 'pdn' ? 'none' : 'algebraic'
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      {/* Top Header Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {/* Custom Geometric SVG Brand Mark */}
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <svg viewBox="0 0 32 32" className="w-5 h-5" aria-hidden="true">
                <rect x="4" y="4" width="10" height="10" rx="1.5" fill="#10b981" />
                <rect x="18" y="4" width="10" height="10" rx="1.5" fill="#334155" />
                <rect x="4" y="18" width="10" height="10" rx="1.5" fill="#334155" />
                <circle cx="23" cy="23" r="5" fill="#ef4444" stroke="#fef08a" strokeWidth="1.5" />
              </svg>
            </div>
            <div className="truncate">
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-slate-100 truncate">
                {dict.appTitle}
              </h1>
              <p className="hidden md:block text-[11px] text-slate-400 truncate">
                {dict.appSubtitle}
              </p>
            </div>
          </div>

          {/* Center Ruleset Status Pill */}
          <div className="hidden lg:flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs">
            <span className="font-medium text-slate-200">
              {locale === 'th' ? rule.nameTh : rule.name}
            </span>
            <span className="text-slate-600">|</span>
            <span
              className={`font-semibold ${
                rule.forcedCapture ? 'text-amber-400' : 'text-emerald-400'
              }`}
            >
              {rule.forcedCapture ? dict.forcedCaptureOn : dict.forcedCaptureOff}
            </span>
          </div>

          {/* Right Controls: Engine Mode, Theme, Language */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setUseApiMode((v) => !v)}
              title={useApiMode ? dict.apiMode : dict.workerMode}
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                useApiMode
                  ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              {useApiMode ? (
                <Server className="w-3.5 h-3.5" strokeWidth={1.75} />
              ) : (
                <Cpu className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              <span>{useApiMode ? 'API' : 'Worker'}</span>
            </button>

            <div className="relative flex items-center">
              <Palette
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none"
                strokeWidth={1.75}
              />
              <select
                value={themeId}
                onChange={(e) => setThemeId(e.target.value as BoardThemeId)}
                aria-label={dict.themeLabel}
                className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs font-medium text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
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
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs font-semibold text-slate-200 transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
              <span>{locale.toUpperCase()}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left / Primary Workspace: Board + Eval Bar + Editor + Toolbar */}
        <section className="xl:col-span-7 flex flex-col items-center gap-4">
          {pvPreviewState && (
            <div className="w-full max-w-[560px] flex items-center justify-between px-4 py-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs font-medium">
              <span>{dict.pvPreviewBanner}</span>
              <button
                type="button"
                onClick={() => setPvPreviewIndex(null)}
                className="px-2.5 py-1 rounded bg-amber-500/25 hover:bg-amber-500/40 text-amber-100 font-semibold transition-colors"
              >
                {dict.exitPreview}
              </button>
            </div>
          )}

          {/* Eval Bar + Interactive Board */}
          <div className="flex items-center gap-3 sm:gap-4">
            <EvalBar
              score={searchResult?.score ?? null}
              turn={turn}
              mateIn={searchResult?.mateIn}
              dict={dict}
            />
            <CheckersBoard
              board={displayedBoard}
              turn={displayedTurn}
              rule={rule}
              theme={theme}
              flipped={flipped}
              coordMode={coordMode}
              editorTool={editorTool}
              legalMoves={legalMoves}
              bestMove={
                pvPreviewState || (isOpponentTurn && !manualOpponentAnalysis)
                  ? null
                  : searchResult?.bestMove ?? null
              }
              previewMove={pvPreviewState ? null : previewMove}
              lastMove={displayedLastMove}
              isPreviewingPv={pvPreviewState !== null}
              onExecuteMove={handleExecuteMove}
              onEditSquare={handleEditSquare}
            />
          </div>

          {/* Board Editor Palette */}
          <div className="w-full max-w-[560px] p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1.5">
              {dict.boardEditor}
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setEditorTool('move')}
                title={dict.selectMoveTool}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  editorTool === 'move'
                    ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <MousePointer2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span className="hidden sm:inline">{dict.selectMoveTool}</span>
              </button>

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
                  onClick={() => setEditorTool(item.id)}
                  title={item.label}
                  className={`p-1.5 rounded-lg border transition-colors ${
                    editorTool === item.id
                      ? 'bg-emerald-600/20 border-emerald-500'
                      : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <PieceSvg piece={item.piece} className="w-5 h-5" />
                </button>
              ))}

              <button
                type="button"
                onClick={() => setEditorTool('eraser')}
                title={dict.eraser}
                className={`p-1.5 rounded-lg border transition-colors ${
                  editorTool === 'eraser'
                    ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <Eraser className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Compact Action Toolbar */}
          <div className="w-full max-w-[560px] flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setAutoSolve((v) => !v)}
              title={dict.autoSolve}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                autoSolve
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Zap className="w-4 h-4" strokeWidth={1.75} />
              <span>{dict.autoSolve}</span>
            </button>

            <button
              type="button"
              disabled={
                !searchResult?.bestMove ||
                pvPreviewState !== null ||
                (isOpponentTurn && !manualOpponentAnalysis)
              }
              onClick={() => {
                if (searchResult?.bestMove) {
                  handleExecuteMove(searchResult.bestMove);
                }
              }}
              title={dict.applyBestMove}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:pointer-events-none text-white transition-colors"
            >
              <Play className="w-4 h-4" strokeWidth={1.75} />
              <span>{dict.applyBestMove}</span>
            </button>

            <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-lg p-0.5">
              <button
                type="button"
                disabled={historyIdx <= 0}
                onClick={handleUndo}
                title={dict.undo}
                className="p-2 rounded-md text-slate-300 hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <Undo2 className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                disabled={historyIdx >= history.length - 1}
                onClick={handleRedo}
                title={dict.redo}
                className="p-2 rounded-md text-slate-300 hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <Redo2 className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-lg p-0.5">
              <button
                type="button"
                onClick={handleResetBoard}
                title={dict.resetBoard}
                className="p-2 rounded-md text-slate-300 hover:bg-slate-800 transition-colors"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={handleClearBoard}
                title={dict.clearBoard}
                className="p-2 rounded-md text-slate-300 hover:bg-slate-800 hover:text-rose-400 transition-colors"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                title={dict.flipBoard}
                className="p-2 rounded-md text-slate-300 hover:bg-slate-800 transition-colors"
              >
                <ArrowUpDown className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={cycleCoordMode}
                title={dict.coordsToggle}
                className="p-2 rounded-md text-slate-300 hover:bg-slate-800 transition-colors"
              >
                <Hash className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyShareLink}
              title={dict.copyShareLink}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 transition-colors"
            >
              {copiedLink ? (
                <Check className="w-4 h-4 text-emerald-400" strokeWidth={1.75} />
              ) : (
                <Share2 className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
              )}
              <span>{copiedLink ? dict.linkCopied : dict.copyShareLink}</span>
            </button>
          </div>
        </section>

        {/* Right Column: Strategy Control Panel & Engine Readout */}
        <aside className="xl:col-span-5 flex flex-col gap-4">
          {/* Strategy Side & Workflow Selector */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {dict.strategySideLabel}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => handleStrategySideChange('red')}
                title={dict.playAsRedDesc}
                className={`flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-lg border text-xs font-semibold transition-colors ${
                  strategySide === 'red'
                    ? 'bg-red-600/20 border-red-500 text-red-200 shadow-sm'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-red-400" strokeWidth={1.75} />
                  <span>{dict.playAsRed}</span>
                </div>
                <span className="text-[10px] font-normal text-slate-400 truncate max-w-full">
                  {dict.playAsRedDesc}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleStrategySideChange('black')}
                title={dict.playAsBlackDesc}
                className={`flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-lg border text-xs font-semibold transition-colors ${
                  strategySide === 'black'
                    ? 'bg-slate-700/60 border-slate-400 text-slate-100 shadow-sm'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-slate-300" strokeWidth={1.75} />
                  <span>{dict.playAsBlack}</span>
                </div>
                <span className="text-[10px] font-normal text-slate-400 truncate max-w-full">
                  {dict.playAsBlackDesc}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleStrategySideChange('both')}
                title={dict.analyzeBothDesc}
                className={`flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-lg border text-xs font-semibold transition-colors ${
                  strategySide === 'both'
                    ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200 shadow-sm'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
                  <span>{dict.analyzeBoth}</span>
                </div>
                <span className="text-[10px] font-normal text-slate-400 truncate max-w-full">
                  {dict.analyzeBothDesc}
                </span>
              </button>
            </div>
          </div>

          {/* Opponent Turn (Manual) Banner OR Primary Calculate CTA */}
          {isOpponentTurn && !manualOpponentAnalysis ? (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                  <Hand className="w-5 h-5 text-amber-300" strokeWidth={1.75} />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="text-sm font-bold text-amber-200">
                    {dict.opponentTurnManualTitle}
                  </div>
                  <p className="text-xs text-amber-100/80 leading-relaxed">
                    {dict.opponentTurnManualDesc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setManualOpponentAnalysis(true);
                  runSearch(board, turn, rule);
                }}
                className="w-full py-2 px-3 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300 flex items-center justify-center gap-2 transition-colors"
              >
                <Cpu className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                <span>{dict.analyzeOpponentAnyway}</span>
              </button>
            </div>
          ) : isSearching ? (
            <button
              type="button"
              onClick={stopSearch}
              className="w-full py-3.5 px-5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm shadow-lg shadow-rose-950/50 flex items-center justify-center gap-2.5 transition-all"
            >
              <Square className="w-4 h-4 fill-current" strokeWidth={1.75} />
              <span>{dict.stopSearch}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => runSearch(board, turn, rule)}
              className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-sm shadow-lg shadow-emerald-950/50 flex items-center justify-center gap-2.5 transition-all"
            >
              <Cpu className="w-4 h-4" strokeWidth={1.75} />
              <span>{dict.calculateBestMove}</span>
            </button>
          )}

          {/* Best Move & Analysis Card */}
          <div
            className={`rounded-xl border p-4 space-y-4 transition-colors ${
              isMySideTurn
                ? 'border-emerald-500/60 bg-emerald-950/20 shadow-lg shadow-emerald-950/20'
                : 'border-slate-800 bg-slate-900/90'
            }`}
          >
            {isMySideTurn && (
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-emerald-500/25">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <Target className="w-4 h-4 text-emerald-400" strokeWidth={1.75} />
                  <span>
                    {isSearching
                      ? strategySide === 'red'
                        ? dict.calculatingForRed
                        : dict.calculatingForBlack
                      : strategySide === 'red'
                      ? dict.strategyReadyForRed
                      : dict.strategyReadyForBlack}
                  </span>
                </div>
                {isSearching && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                )}
              </div>
            )}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {dict.bestMove}
                </div>
                <div className="mt-1 flex items-center gap-2.5 flex-wrap">
                  <span className="text-xl sm:text-2xl font-mono font-bold text-emerald-400">
                    {isOpponentTurn && !manualOpponentAnalysis
                      ? '--'
                      : searchResult?.bestMove
                      ? formatMoveNotation(searchResult.bestMove, rule.boardSize)
                      : dict.noLegalMoves}
                  </span>
                  {searchResult?.bestMove &&
                    searchResult.bestMove.captures.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold">
                        {dict.captureCount} {searchResult.bestMove.captures.length}
                      </span>
                    )}
                </div>
              </div>
              {isSearching && (
                <span className="px-2 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono animate-pulse">
                  {dict.calculating}
                </span>
              )}
            </div>

            {/* Compact Stats Row */}
            <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-800/80">
              <div className="bg-slate-950/70 rounded-lg p-2 border border-slate-800/60">
                <div className="text-[10px] text-slate-400 uppercase">{dict.eval}</div>
                <div className="text-sm font-mono font-bold text-slate-100 mt-0.5">
                  {searchResult
                    ? formatScoreText(searchResult.score, searchResult.mateIn)
                    : '--'}
                </div>
              </div>
              <div className="bg-slate-950/70 rounded-lg p-2 border border-slate-800/60">
                <div className="text-[10px] text-slate-400 uppercase">{dict.depth}</div>
                <div className="text-sm font-mono font-bold text-slate-100 mt-0.5">
                  {searchResult ? `d${searchResult.depth}` : '--'}
                </div>
              </div>
              <div className="bg-slate-950/70 rounded-lg p-2 border border-slate-800/60">
                <div className="text-[10px] text-slate-400 uppercase">{dict.speed}</div>
                <div className="text-sm font-mono font-bold text-slate-100 mt-0.5">
                  {searchResult ? `${Math.round(searchResult.nps / 1000)}k/s` : '--'}
                </div>
              </div>
              <div className="bg-slate-950/70 rounded-lg p-2 border border-slate-800/60">
                <div className="text-[10px] text-slate-400 uppercase">{dict.time}</div>
                <div className="text-sm font-mono font-bold text-slate-100 mt-0.5">
                  {searchResult ? `${searchResult.timeMs}ms` : '--'}
                </div>
              </div>
            </div>

            {/* Top 3 Candidate Moves */}
            {searchResult && searchResult.topMoves.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {dict.topCandidates}
                </div>
                <div className="space-y-1">
                  {searchResult.topMoves.map((cand, idx) => (
                    <button
                      key={`${cand.notation}-${idx}`}
                      type="button"
                      onMouseEnter={() => setPreviewMove(cand.move)}
                      onMouseLeave={() => setPreviewMove(null)}
                      onClick={() => handleExecuteMove(cand.move)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-slate-950/80 hover:bg-slate-800/80 border border-slate-800/80 hover:border-emerald-500/40 text-xs transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center font-mono font-bold text-[11px] ${
                            idx === 0
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-mono font-semibold text-slate-100">
                          {cand.notation}
                        </span>
                      </div>
                      <span className="font-mono font-semibold text-slate-300">
                        {formatScoreText(cand.score)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Principal Variation (PV) Line */}
            {searchResult && searchResult.pv.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {dict.pvLine}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {searchResult.pv.slice(0, 8).map((m, idx) => (
                    <button
                      key={`pv-${idx}`}
                      type="button"
                      onClick={() =>
                        setPvPreviewIndex((cur) => (cur === idx ? null : idx))
                      }
                      className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors ${
                        pvPreviewIndex === idx
                          ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {idx + 1}. {formatMoveNotation(m, rule.boardSize)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Turn to Move Selector */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {dict.turnToMove}
              </span>
              <button
                type="button"
                onClick={() => setLockTurn((l) => !l)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                  lockTurn
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {lockTurn ? (
                  <Lock className="w-3 h-3" strokeWidth={1.75} />
                ) : (
                  <Unlock className="w-3 h-3" strokeWidth={1.75} />
                )}
                <span>{lockTurn ? dict.lockTurn : dict.unlockTurn}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTurn('red')}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                  turn === 'red'
                    ? 'bg-red-600/20 border-red-500 text-red-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="w-3 h-3 rounded-full bg-red-500 border border-red-300" />
                <span>{dict.redTurn}</span>
              </button>
              <button
                type="button"
                onClick={() => setTurn('black')}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                  turn === 'black'
                    ? 'bg-slate-700/50 border-slate-400 text-slate-100'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="w-3 h-3 rounded-full bg-slate-800 border border-slate-500" />
                <span>{dict.blackTurn}</span>
              </button>
            </div>
          </div>

          {/* Ruleset & Forced Capture Panel */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {dict.rulesetAndRules}
              </span>
              <button
                type="button"
                onClick={() => setIsCustomRulesOpen(true)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-950 border border-slate-800 hover:border-slate-700 text-xs font-medium text-slate-300 transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
                <span>{dict.customRules}</span>
              </button>
            </div>

            <select
              value={rule.id === 'custom' ? 'thai' : rule.id}
              onChange={(e) => handlePresetChange(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm font-medium text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              {RULE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {locale === 'th' ? preset.nameTh : preset.name}
                </option>
              ))}
            </select>

            {/* Prominent Forced Capture Switch */}
            <button
              type="button"
              onClick={handleToggleForcedCapture}
              className={`w-full p-3 rounded-lg border text-left transition-colors ${
                rule.forcedCapture
                  ? 'bg-amber-500/10 border-amber-500/40'
                  : 'bg-emerald-500/10 border-emerald-500/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {rule.forcedCapture ? (
                    <ShieldAlert className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-emerald-400" strokeWidth={1.75} />
                  )}
                  <span
                    className={`text-xs font-bold ${
                      rule.forcedCapture ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {rule.forcedCapture
                      ? dict.forcedCaptureOn
                      : dict.forcedCaptureOff}
                  </span>
                </div>
                <div
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    rule.forcedCapture ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      rule.forcedCapture ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </div>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-300/90 leading-relaxed">
                {rule.forcedCapture
                  ? dict.forcedCaptureDescOn
                  : dict.forcedCaptureDescOff}
              </p>
            </button>
          </div>

          {/* Search Depth / Time Control */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {dict.searchControl}
            </div>
            <div className="grid grid-cols-4 gap-1.5">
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
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                    searchPreset === p.id
                      ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {searchPreset === 'fixed' && (
              <div className="flex items-center gap-3 pt-1">
                <input
                  type="range"
                  min={4}
                  max={16}
                  value={fixedDepth}
                  onChange={(e) => setFixedDepth(Number(e.target.value))}
                  className="flex-1 accent-emerald-500"
                />
                <span className="text-xs font-mono font-bold text-emerald-400 w-10 text-right">
                  d{fixedDepth}
                </span>
              </div>
            )}
          </div>

          {/* Move History Log */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {dict.moveHistory}
            </div>
            <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
              {history.length <= 1 ? (
                <div className="text-xs text-slate-500 py-2">{dict.noMovesYet}</div>
              ) : (
                history.map((entry, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setPvPreviewIndex(null);
                      setPreviewMove(null);
                      setManualOpponentAnalysis(false);
                      setSearchResult(null);
                      setBoard(cloneBoard(entry.board));
                      setTurn(entry.turn);
                      setHistoryIdx(idx);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs font-mono transition-colors ${
                      historyIdx === idx
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                        : 'text-slate-300 hover:bg-slate-800/70'
                    }`}
                  >
                    <span>
                      {idx === 0
                        ? `0. ${dict.startPosition}`
                        : `${idx}. ${entry.notation}`}
                    </span>
                    <span className="text-[10px] uppercase text-slate-500">
                      {entry.turn}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </aside>
      </main>

      {isCustomRulesOpen && (
        <CustomRulesModal
          isOpen={isCustomRulesOpen}
          rule={rule}
          dict={dict}
          onClose={() => setIsCustomRulesOpen(false)}
          onApply={handleApplyCustomRules}
        />
      )}
    </div>
  );
}

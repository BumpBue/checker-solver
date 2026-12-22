'use client';

import React from 'react';
import { OthelloColor } from '@/engine/othello/types';
import { Dictionary } from '@/lib/i18n';

interface OthelloEvalBarProps {
  score: number | null; // relative to side to move
  isExact: boolean;
  turn: OthelloColor;
  flipped?: boolean;
  dict: Dictionary;
}

export function formatOthelloEvalDisplay(
  score: number | null,
  isExact: boolean,
  turn: OthelloColor
): { label: string; blackScore: number; blackWinning: boolean } {
  if (score === null) {
    return { label: '=', blackScore: 0, blackWinning: false };
  }

  // Convert side-to-move score to Black's perspective
  const blackScore = turn === 'black' ? score : -score;

  if (isExact) {
    if (blackScore === 0) {
      return { label: '0', blackScore: 0, blackWinning: false };
    }
    return {
      label: `${blackScore > 0 ? '+' : ''}${blackScore}`,
      blackScore,
      blackWinning: blackScore > 0,
    };
  }

  const discs = blackScore / 100;
  if (Math.abs(discs) < 0.05) {
    return { label: '=', blackScore: 0, blackWinning: false };
  }

  return {
    label: `${discs > 0 ? '+' : ''}${discs.toFixed(1)}`,
    blackScore,
    blackWinning: blackScore > 0,
  };
}

export function OthelloEvalBar({
  score,
  isExact,
  turn,
  flipped = false,
  dict,
}: OthelloEvalBarProps) {
  const { label, blackScore, blackWinning } = formatOthelloEvalDisplay(
    score,
    isExact,
    turn
  );

  let blackPct = 50;
  if (score !== null) {
    if (isExact) {
      const scaled = Math.tanh(blackScore / 18);
      blackPct = Math.round(50 + scaled * 46);
    } else {
      const scaled = Math.tanh(blackScore / 700);
      blackPct = Math.round(50 + scaled * 46);
    }
  }

  const tooltip =
    score === null || label === '=' || label === '0'
      ? dict.even
      : `${blackWinning ? dict.othelloBlackAdvantage : dict.othelloWhiteAdvantage} (${label})`;

  const badgeTone =
    label === '=' || label === '0'
      ? 'bg-slate-900/95 border-slate-700/80 text-slate-300'
      : blackWinning
      ? 'bg-slate-950 border-emerald-500/55 text-emerald-200'
      : 'bg-slate-100/95 border-slate-300 text-slate-900';

  return (
    <div
      className="self-stretch flex flex-col items-center gap-1.5 select-none shrink-0"
      title={tooltip}
      aria-label={`Othello Evaluation: ${label}`}
      data-testid="othello-eval-bar"
    >
      <div
        className={`min-w-[2.75rem] text-center text-[11px] font-mono tabular-nums font-semibold tracking-tight border px-1.5 py-0.5 rounded-md transition-colors duration-200 ${badgeTone}`}
      >
        {label}
      </div>

      <div
        className={`relative w-4 sm:w-5 flex-1 min-h-[240px] rounded-lg overflow-hidden border border-slate-700/85 bg-[#0c111b] shadow-inner flex ${
          flipped ? 'flex-col-reverse' : 'flex-col'
        }`}
      >
        {/* White advantage segment (top by default) */}
        <div
          className="w-full bg-gradient-to-b from-slate-100 via-slate-200 to-slate-300 transition-all duration-500 ease-out"
          style={{ height: `${100 - blackPct}%` }}
        />
        {/* Black advantage segment (bottom by default) */}
        <div
          className="w-full bg-gradient-to-t from-[#070a10] via-[#131b2b] to-[#1e293b] transition-all duration-500 ease-out"
          style={{ height: `${blackPct}%` }}
        />
        {/* 50% equilibrium tick */}
        <div className="absolute inset-x-0 top-1/2 h-[1.5px] bg-emerald-400/75 shadow-sm pointer-events-none" />
      </div>
    </div>
  );
}

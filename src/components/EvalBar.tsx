'use client';

import React from 'react';
import { MATE_SCORE } from '@/engine/search';
import { Color } from '@/engine/types';
import { Dictionary } from '@/lib/i18n';

interface EvalBarProps {
  score: number | null; // relative to side to move
  turn: Color;
  mateIn?: number;
  flipped?: boolean;
  dict: Dictionary;
}

export function formatEvalDisplay(
  score: number | null,
  turn: Color,
  mateIn?: number
): { label: string; redScore: number; isMate: boolean; redWinning: boolean } {
  if (score === null) {
    return { label: '=', redScore: 0, isMate: false, redWinning: false };
  }

  const redScore = turn === 'red' ? score : -score;
  const isMate =
    mateIn !== undefined && Math.abs(redScore) >= MATE_SCORE - 1000;

  if (isMate) {
    return {
      label: `M${mateIn}`,
      redScore,
      isMate: true,
      redWinning: redScore >= 0,
    };
  }

  const pawns = redScore / 100;
  if (Math.abs(pawns) < 0.05) {
    return { label: '=', redScore, isMate: false, redWinning: false };
  }

  return {
    label: `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`,
    redScore,
    isMate: false,
    redWinning: redScore > 0,
  };
}

export function EvalBar({
  score,
  turn,
  mateIn,
  flipped = false,
  dict,
}: EvalBarProps) {
  const { label, redScore, isMate, redWinning } = formatEvalDisplay(
    score,
    turn,
    mateIn
  );

  // Map centipawn score to Red percentage [4%, 96%] using smooth tanh curve
  let redPct = 50;
  if (score !== null) {
    if (isMate) {
      redPct = redWinning ? 97 : 3;
    } else {
      const scaled = Math.tanh(redScore / 450);
      redPct = Math.round(50 + scaled * 46);
    }
  }

  const tooltip =
    score === null || label === '='
      ? dict.even
      : isMate
      ? `${redWinning ? dict.redAdvantage : dict.blackAdvantage} (${dict.winIn} ${mateIn})`
      : `${redScore > 0 ? dict.redAdvantage : dict.blackAdvantage} (${label})`;

  const badgeTone =
    label === '='
      ? 'bg-slate-900 border-slate-700/80 text-slate-300'
      : redScore > 0
      ? 'bg-red-950/80 border-red-500/50 text-red-200'
      : 'bg-slate-900 border-slate-500/60 text-slate-200';

  return (
    <div
      className="self-stretch flex flex-col items-center gap-1.5 select-none shrink-0"
      title={tooltip}
      aria-label={`Evaluation: ${label}`}
    >
      <div
        className={`min-w-[2.6rem] text-center text-[11px] font-mono tabular-nums font-bold border px-1.5 py-0.5 rounded-md transition-colors ${badgeTone}`}
      >
        {label}
      </div>

      <div
        className={`relative w-4 sm:w-5 flex-1 min-h-[240px] rounded-md overflow-hidden border border-slate-700/90 bg-slate-900 shadow-inner flex ${
          flipped ? 'flex-col-reverse' : 'flex-col'
        }`}
      >
        {/* Black advantage bar segment */}
        <div
          className="w-full bg-gradient-to-b from-slate-950 to-slate-800 transition-all duration-300 ease-out"
          style={{ height: `${100 - redPct}%` }}
        />
        {/* Red advantage bar segment */}
        <div
          className="w-full bg-gradient-to-t from-red-700 via-red-600 to-rose-500 transition-all duration-300 ease-out"
          style={{ height: `${redPct}%` }}
        />
        {/* Midline 50% marker */}
        <div className="absolute left-0 right-0 top-1/2 h-[1.5px] bg-slate-300/60 pointer-events-none" />
      </div>
    </div>
  );
}

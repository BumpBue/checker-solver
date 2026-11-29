'use client';

import React from 'react';
import { MATE_SCORE } from '@/engine/search';
import { Color } from '@/engine/types';
import { Dictionary } from '@/lib/i18n';

interface EvalBarProps {
  score: number | null; // relative to side to move
  turn: Color;
  mateIn?: number;
  dict: Dictionary;
}

export function EvalBar({ score, turn, mateIn, dict }: EvalBarProps) {
  // Normalize to Red's perspective (positive = Red advantage, negative = Black advantage)
  const redScore =
    score === null ? 0 : turn === 'red' ? score : -score;

  // Map centipawn score to Red percentage [5%, 95%] using tanh curve
  let redPct = 50;
  if (score !== null) {
    if (Math.abs(redScore) >= MATE_SCORE - 1000) {
      redPct = redScore > 0 ? 97 : 3;
    } else {
      const scaled = Math.tanh(redScore / 450);
      redPct = Math.round(50 + scaled * 45);
    }
  }

  let label = '0.0';
  if (score !== null) {
    if (Math.abs(redScore) >= MATE_SCORE - 1000 && mateIn !== undefined) {
      label = redScore > 0 ? `R#${mateIn}` : `B#${mateIn}`;
    } else {
      const pawns = redScore / 100;
      label = `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
    }
  }

  const redTitle =
    score === null
      ? dict.even
      : Math.abs(redScore) >= MATE_SCORE - 1000 && mateIn !== undefined
      ? `${redScore > 0 ? dict.redAdvantage : dict.blackAdvantage}: ${dict.winIn} ${mateIn}`
      : `${redScore >= 0 ? dict.redAdvantage : dict.blackAdvantage} (${label})`;

  return (
    <div
      className="flex flex-col items-center gap-1.5 select-none"
      title={redTitle}
    >
      <div className="text-[11px] font-mono font-semibold text-slate-300 bg-slate-900 border border-slate-700/80 px-1.5 py-0.5 rounded">
        {label}
      </div>
      <div className="relative w-5 sm:w-6 h-[320px] sm:h-[460px] lg:h-[520px] rounded-md overflow-hidden border border-slate-700 bg-slate-900 shadow-inner flex flex-col">
        {/* Black portion (top) */}
        <div
          className="w-full bg-slate-900 transition-all duration-300 ease-out"
          style={{ height: `${100 - redPct}%` }}
        />
        {/* Red portion (bottom) */}
        <div
          className="w-full bg-gradient-to-t from-red-700 to-red-500 transition-all duration-300 ease-out"
          style={{ height: `${redPct}%` }}
        />
        {/* Center 50% tick */}
        <div className="absolute left-0 right-0 top-1/2 h-[1px] bg-slate-400/50 pointer-events-none" />
      </div>
    </div>
  );
}

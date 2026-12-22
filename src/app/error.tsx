'use client';

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { DICTIONARIES } from '@/lib/i18n';

export default function GlobalRouteError({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}) {
  const dict = DICTIONARIES.en;
  const message = error instanceof Error ? error.message : 'Unexpected route error';

  return (
    <div className="min-h-dvh flex items-center justify-center bg-slate-950 text-slate-100 p-6">
      <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-rose-400" strokeWidth={1.75} />
          </div>
          <h2 className="text-base font-bold text-slate-100">
            {dict.errorBoundaryTitle}
          </h2>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          {dict.errorBoundaryDesc}
        </p>

        <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-rose-300 break-words">
          {message}
        </div>

        <button
          type="button"
          onClick={() => {
            if (retry) retry();
            else if (reset) reset();
          }}
          className="w-full min-h-11 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
          <span>{dict.errorBoundaryReset}</span>
        </button>
      </div>
    </div>
  );
}

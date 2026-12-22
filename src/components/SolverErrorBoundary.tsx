'use client';

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { DICTIONARIES } from '@/lib/i18n';

interface SolverErrorBoundaryProps {
  children: React.ReactNode;
}

interface SolverErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  resetSeed: number;
}

export class SolverErrorBoundary extends React.Component<
  SolverErrorBoundaryProps,
  SolverErrorBoundaryState
> {
  constructor(props: SolverErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      resetSeed: 0,
    };
  }

  static getDerivedStateFromError(error: unknown): Partial<SolverErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : 'Unexpected runtime error',
    };
  }

  handleReset = () => {
    if (typeof window !== 'undefined' && window.location.search) {
      try {
        window.history.replaceState(null, '', window.location.pathname);
      } catch {
        // Ignore history state errors in restricted environments
      }
    }
    this.setState((prev) => ({
      hasError: false,
      errorMessage: '',
      resetSeed: prev.resetSeed + 1,
    }));
  };

  render() {
    if (this.state.hasError) {
      const dict = DICTIONARIES.en;
      const dictTh = DICTIONARIES.th;
      return (
        <div className="min-h-dvh flex items-center justify-center bg-slate-950 text-slate-100 p-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-400" strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-100">
                  {dict.errorBoundaryTitle}
                </h2>
                <p className="text-xs text-slate-400">{dictTh.errorBoundaryTitle}</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {dict.errorBoundaryDesc}
            </p>

            {this.state.errorMessage && (
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-rose-300 break-words">
                {this.state.errorMessage}
              </div>
            )}

            <button
              type="button"
              onClick={this.handleReset}
              className="w-full min-h-11 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
              <span>{dict.errorBoundaryReset}</span>
            </button>
          </div>
        </div>
      );
    }

    return (
      <React.Fragment key={this.state.resetSeed}>
        {this.props.children}
      </React.Fragment>
    );
  }
}

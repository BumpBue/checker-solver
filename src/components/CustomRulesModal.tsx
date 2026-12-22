'use client';

import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { Color, RuleConfig } from '@/engine/types';
import { Dictionary } from '@/lib/i18n';
import { sanitizeRuleConfig } from '@/lib/solverState';

interface CustomRulesModalProps {
  isOpen: boolean;
  rule: RuleConfig;
  dict: Dictionary;
  onClose: () => void;
  onApply: (updated: RuleConfig) => void;
}

const BOOLEAN_KEYS: (Exclude<keyof Dictionary['ruleFlags'], 'boardSize'>)[] = [
  'orthogonal',
  'forcedCapture',
  'maxCapture',
  'maxCaptureKingPriority',
  'flyingKing',
  'kingMustLandDirectlyBehind',
  'menCaptureBackward',
  'menMoveSideways',
  'menCanCaptureKings',
  'midJumpPromotion',
  'removeCapturedDuringJump',
];

export function CustomRulesModal({
  isOpen,
  rule,
  dict,
  onClose,
  onApply,
}: CustomRulesModalProps) {
  const [draft, setDraft] = useState<RuleConfig>(() => sanitizeRuleConfig(rule));

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleFlag = (key: keyof RuleConfig) => {
    setDraft((prev) => {
      const next = {
        ...prev,
        id: 'custom',
        name: 'Custom Rules',
        nameTh: 'กติกากำหนดเอง',
        [key]: !prev[key],
      };
      return sanitizeRuleConfig(next);
    });
  };

  const handleBoardSizeChange = (sz: 8 | 10) => {
    setDraft((prev) => {
      const defaultRows: 2 | 3 | 4 = prev.orthogonal
        ? 2
        : sz === 10
        ? 4
        : prev.startingRows > 3
        ? 3
        : prev.startingRows;
      return sanitizeRuleConfig({
        ...prev,
        id: 'custom',
        name: 'Custom Rules',
        nameTh: 'กติกากำหนดเอง',
        boardSize: sz,
        startingRows: defaultRows,
      });
    });
  };

  const validRowOptions: (2 | 3 | 4)[] = draft.orthogonal
    ? [2]
    : draft.boardSize === 10
    ? [2, 3, 4]
    : [2, 3];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={dict.customRulesTitle}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-900/95">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-emerald-400" strokeWidth={1.75} />
            <h2 className="text-base font-semibold text-slate-100">
              {dict.customRulesTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 min-w-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
            aria-label={dict.close}
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="p-4 sm:p-5 max-h-[68vh] overflow-y-auto space-y-2.5">
          {/* Board size selector */}
          <div className="flex items-center justify-between p-3 rounded-lg bg-slate-950/70 border border-slate-800">
            <span className="text-sm text-slate-200">
              {dict.ruleFlags.boardSize}
            </span>
            <div className="flex rounded-md overflow-hidden border border-slate-700">
              {([8, 10] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => handleBoardSizeChange(sz)}
                  className={`min-h-9 px-3.5 py-1 text-xs font-mono font-semibold transition-colors ${
                    draft.boardSize === sz
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sz}x{sz}
                </button>
              ))}
            </div>
          </div>

          {/* Starting rows selector */}
          <div className="flex items-center justify-between p-3 rounded-lg bg-slate-950/70 border border-slate-800">
            <span className="text-sm text-slate-200">
              {dict.startingRowsLabel}
            </span>
            <div className="flex rounded-md overflow-hidden border border-slate-700">
              {validRowOptions.map((rows) => (
                <button
                  key={rows}
                  type="button"
                  onClick={() =>
                    setDraft((prev) =>
                      sanitizeRuleConfig({
                        ...prev,
                        id: 'custom',
                        name: 'Custom Rules',
                        nameTh: 'กติกากำหนดเอง',
                        startingRows: rows,
                      })
                    )
                  }
                  className={`min-h-9 px-3 py-1 text-xs font-mono font-semibold transition-colors ${
                    draft.startingRows === rows
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {rows}
                </button>
              ))}
            </div>
          </div>

          {/* First move color selector */}
          <div className="flex items-center justify-between p-3 rounded-lg bg-slate-950/70 border border-slate-800">
            <span className="text-sm text-slate-200">{dict.firstMoveLabel}</span>
            <div className="flex rounded-md overflow-hidden border border-slate-700">
              {(['black', 'red'] as Color[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      id: 'custom',
                      name: 'Custom Rules',
                      nameTh: 'กติกากำหนดเอง',
                      firstMoveColor: c,
                    }))
                  }
                  className={`min-h-9 px-3 py-1 text-xs font-semibold transition-colors ${
                    draft.firstMoveColor === c
                      ? c === 'red'
                        ? 'bg-red-600 text-white'
                        : 'bg-slate-700 text-white'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {c === 'red' ? dict.mySideRed : dict.mySideBlack}
                </button>
              ))}
            </div>
          </div>

          {/* Boolean toggles */}
          {BOOLEAN_KEYS.map((key) => {
            const val = Boolean(draft[key as keyof RuleConfig]);
            return (
              <div
                key={key}
                onClick={() => toggleFlag(key as keyof RuleConfig)}
                className="flex items-center justify-between p-3 rounded-lg bg-slate-950/70 border border-slate-800 hover:border-slate-700 cursor-pointer transition-colors"
              >
                <span className="text-sm text-slate-200 pr-4 select-none">
                  {dict.ruleFlags[key]}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={val}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFlag(key as keyof RuleConfig);
                  }}
                  className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors ${
                    val ? 'bg-emerald-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      val ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-slate-800 bg-slate-900/95">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 transition-colors"
          >
            {dict.close}
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(sanitizeRuleConfig(draft));
              onClose();
            }}
            className="min-h-10 px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
          >
            {dict.applyRules}
          </button>
        </div>
      </div>
    </div>
  );
}

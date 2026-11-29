'use client';

import React, { useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { RuleConfig } from '@/engine/types';
import { Dictionary } from '@/lib/i18n';

interface CustomRulesModalProps {
  isOpen: boolean;
  rule: RuleConfig;
  dict: Dictionary;
  onClose: () => void;
  onApply: (updated: RuleConfig) => void;
}

const BOOLEAN_KEYS: (keyof Dictionary['ruleFlags'])[] = [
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
  const [draft, setDraft] = useState<RuleConfig>(rule);

  if (!isOpen) return null;

  const toggleFlag = (key: keyof RuleConfig) => {
    setDraft((prev) => ({
      ...prev,
      id: 'custom',
      [key]: !prev[key],
    }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900/90">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-emerald-400" strokeWidth={1.75} />
            <h2 className="text-base font-semibold text-slate-100">
              {dict.customRulesTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
            aria-label={dict.close}
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="p-5 max-h-[68vh] overflow-y-auto space-y-3">
          {/* Board size selector */}
          <div className="flex items-center justify-between p-3 rounded-lg bg-slate-950/60 border border-slate-800">
            <span className="text-sm text-slate-200">
              {dict.ruleFlags.boardSize}
            </span>
            <div className="flex rounded-md overflow-hidden border border-slate-700">
              {([8, 10] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, id: 'custom', boardSize: sz }))
                  }
                  className={`px-3 py-1 text-xs font-mono font-semibold transition-colors ${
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

          {/* Boolean toggles */}
          {BOOLEAN_KEYS.map((key) => {
            if (key === 'boardSize') return null;
            const val = Boolean(draft[key as keyof RuleConfig]);
            return (
              <label
                key={key}
                className="flex items-center justify-between p-3 rounded-lg bg-slate-950/60 border border-slate-800 hover:border-slate-700 cursor-pointer transition-colors"
              >
                <span className="text-sm text-slate-200 pr-4">
                  {dict.ruleFlags[key]}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={val}
                  onClick={() => toggleFlag(key as keyof RuleConfig)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    val ? 'bg-emerald-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      val ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-slate-800 bg-slate-900/90">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 transition-colors"
          >
            {dict.close}
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
          >
            {dict.applyRules}
          </button>
        </div>
      </div>
    </div>
  );
}

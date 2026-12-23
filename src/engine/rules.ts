import { RuleConfig } from './types';

export const RULE_PRESETS: RuleConfig[] = [
  {
    id: 'thai',
    name: 'Thai Checkers',
    nameTh: 'หมากฮอสไทย',
    boardSize: 8,
    orthogonal: false,
    startingRows: 2,
    forcedCapture: true,
    maxCapture: false,
    maxCaptureKingPriority: false,
    flyingKing: true,
    kingFlyingFirstCapture: true,
    kingFlyingChainCapture: false,
    kingMustLandDirectlyBehind: true,
    menCaptureBackward: false,
    menMoveSideways: false,
    menCanCaptureKings: true,
    midJumpPromotion: false,
    removeCapturedDuringJump: false,
    firstMoveColor: 'black',
  },
  {
    id: 'thai_free',
    name: 'Thai Checkers (No Forced Capture)',
    nameTh: 'หมากฮอสไทย (ไม่บังคับกิน)',
    boardSize: 8,
    orthogonal: false,
    startingRows: 2,
    forcedCapture: false,
    maxCapture: false,
    maxCaptureKingPriority: false,
    flyingKing: true,
    kingFlyingFirstCapture: true,
    kingFlyingChainCapture: false,
    kingMustLandDirectlyBehind: true,
    menCaptureBackward: false,
    menMoveSideways: false,
    menCanCaptureKings: true,
    midJumpPromotion: false,
    removeCapturedDuringJump: false,
    firstMoveColor: 'black',
  },
  {
    id: 'us',
    name: 'Standard English / US',
    nameTh: 'มาตรฐาน US / อังกฤษ',
    boardSize: 8,
    orthogonal: false,
    startingRows: 3,
    forcedCapture: true,
    maxCapture: false,
    maxCaptureKingPriority: false,
    flyingKing: false,
    kingFlyingFirstCapture: false,
    kingFlyingChainCapture: false,
    kingMustLandDirectlyBehind: false,
    menCaptureBackward: false,
    menMoveSideways: false,
    menCanCaptureKings: true,
    midJumpPromotion: false,
    removeCapturedDuringJump: false,
    firstMoveColor: 'black',
  },
  {
    id: 'brazilian',
    name: 'Brazilian Checkers (8x8)',
    nameTh: 'บราซิล 8x8',
    boardSize: 8,
    orthogonal: false,
    startingRows: 3,
    forcedCapture: true,
    maxCapture: true,
    maxCaptureKingPriority: false,
    flyingKing: true,
    kingFlyingFirstCapture: true,
    kingFlyingChainCapture: true,
    kingMustLandDirectlyBehind: false,
    menCaptureBackward: true,
    menMoveSideways: false,
    menCanCaptureKings: true,
    midJumpPromotion: false,
    removeCapturedDuringJump: false,
    firstMoveColor: 'red',
  },
  {
    id: 'russian',
    name: 'Russian Checkers (Shashki)',
    nameTh: 'รัสเซีย (Shashki)',
    boardSize: 8,
    orthogonal: false,
    startingRows: 3,
    forcedCapture: true,
    maxCapture: false,
    maxCaptureKingPriority: false,
    flyingKing: true,
    kingFlyingFirstCapture: true,
    kingFlyingChainCapture: true,
    kingMustLandDirectlyBehind: false,
    menCaptureBackward: true,
    menMoveSideways: false,
    menCanCaptureKings: true,
    midJumpPromotion: true,
    removeCapturedDuringJump: false,
    firstMoveColor: 'red',
  },
  {
    id: 'italian',
    name: 'Italian Dama',
    nameTh: 'อิตาลี (Italian Dama)',
    boardSize: 8,
    orthogonal: false,
    startingRows: 3,
    forcedCapture: true,
    maxCapture: true,
    maxCaptureKingPriority: true,
    flyingKing: false,
    kingFlyingFirstCapture: false,
    kingFlyingChainCapture: false,
    kingMustLandDirectlyBehind: false,
    menCaptureBackward: false,
    menMoveSideways: false,
    menCanCaptureKings: false,
    midJumpPromotion: false,
    removeCapturedDuringJump: false,
    firstMoveColor: 'red',
  },
  {
    id: 'international',
    name: 'International Draughts (10x10 FMJD)',
    nameTh: 'สากล 10x10 (FMJD)',
    boardSize: 10,
    orthogonal: false,
    startingRows: 4,
    forcedCapture: true,
    maxCapture: true,
    maxCaptureKingPriority: false,
    flyingKing: true,
    kingFlyingFirstCapture: true,
    kingFlyingChainCapture: true,
    kingMustLandDirectlyBehind: false,
    menCaptureBackward: true,
    menMoveSideways: false,
    menCanCaptureKings: true,
    midJumpPromotion: false,
    removeCapturedDuringJump: false,
    firstMoveColor: 'red',
  },
  {
    id: 'turkish',
    name: 'Turkish Dama (64-Square Orthogonal)',
    nameTh: 'ตุรกี (64 ช่องแนวตั้ง-นอน)',
    boardSize: 8,
    orthogonal: true,
    startingRows: 2,
    forcedCapture: true,
    maxCapture: true,
    maxCaptureKingPriority: false,
    flyingKing: true,
    kingFlyingFirstCapture: true,
    kingFlyingChainCapture: true,
    kingMustLandDirectlyBehind: false,
    menCaptureBackward: false,
    menMoveSideways: true,
    menCanCaptureKings: true,
    midJumpPromotion: false,
    removeCapturedDuringJump: true,
    firstMoveColor: 'red',
  },
];

export function canKingFlyFirstCapture(rule: RuleConfig): boolean {
  if (!rule.flyingKing) return false;
  return rule.kingFlyingFirstCapture ?? true;
}

export function canKingFlyChainCapture(rule: RuleConfig): boolean {
  if (!rule.flyingKing) return false;
  if (rule.kingFlyingChainCapture !== undefined) {
    return rule.kingFlyingChainCapture;
  }
  return rule.id !== 'thai' && rule.id !== 'thai_free';
}

export function getRulePreset(id: string): RuleConfig {
  return RULE_PRESETS.find((r) => r.id === id) ?? RULE_PRESETS[0];
}

export function ruleConfigHash(rule: RuleConfig): number {
  let h = 2166136261;
  const mix = (v: number) => {
    h ^= v;
    h = Math.imul(h, 16777619);
  };
  mix(rule.boardSize);
  mix(rule.orthogonal ? 1 : 0);
  mix(rule.forcedCapture ? 1 : 0);
  mix(rule.maxCapture ? 1 : 0);
  mix(rule.maxCaptureKingPriority ? 1 : 0);
  mix(rule.flyingKing ? 1 : 0);
  mix(canKingFlyFirstCapture(rule) ? 1 : 0);
  mix(canKingFlyChainCapture(rule) ? 1 : 0);
  mix(rule.kingMustLandDirectlyBehind ? 1 : 0);
  mix(rule.menCaptureBackward ? 1 : 0);
  mix(rule.menMoveSideways ? 1 : 0);
  mix(rule.menCanCaptureKings ? 1 : 0);
  mix(rule.midJumpPromotion ? 1 : 0);
  mix(rule.removeCapturedDuringJump ? 1 : 0);
  return h >>> 0;
}

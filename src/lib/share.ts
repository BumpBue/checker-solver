import {
  canKingFlyChainCapture,
  canKingFlyFirstCapture,
  getRulePreset,
} from '@/engine/rules';
import { Color, RuleConfig } from '@/engine/types';
import {
  bitboardToInt8Array,
  int8ArrayToBitboard,
  isStandardPlayableMask,
  normPlayableHi,
  normPlayableLo,
} from '@/engine/othello/bitboard';
import {
  FULL_MASK_32,
  OthelloBitboard,
  OthelloColor,
} from '@/engine/othello/types';

const PIECE_CHAR: Record<number, string> = {
  '0': '.',
  '1': 'r',
  '2': 'R',
  '-1': 'b',
  '-2': 'B',
};

const CHAR_PIECE: Record<string, number> = {
  '.': 0,
  r: 1,
  R: 2,
  b: -1,
  B: -2,
};

export function serializeStateToQuery(
  board: Int8Array,
  turn: Color,
  rule: RuleConfig
): string {
  const bStr = Array.from(board)
    .map((p) => PIECE_CHAR[p] ?? '.')
    .join('');
  const params = new URLSearchParams();
  params.set('b', bStr);
  params.set('t', turn === 'red' ? 'r' : 'b');
  params.set('r', rule.id);
  params.set(
    'flags',
    [
      rule.boardSize,
      rule.orthogonal ? 1 : 0,
      rule.forcedCapture ? 1 : 0,
      rule.maxCapture ? 1 : 0,
      rule.maxCaptureKingPriority ? 1 : 0,
      rule.flyingKing ? 1 : 0,
      rule.kingMustLandDirectlyBehind ? 1 : 0,
      rule.menCaptureBackward ? 1 : 0,
      rule.menMoveSideways ? 1 : 0,
      rule.menCanCaptureKings ? 1 : 0,
      rule.midJumpPromotion ? 1 : 0,
      rule.removeCapturedDuringJump ? 1 : 0,
      canKingFlyFirstCapture(rule) ? 1 : 0,
      canKingFlyChainCapture(rule) ? 1 : 0,
    ].join(',')
  );
  return params.toString();
}

export function deserializeStateFromSearchParams(
  search: string
): { board: Int8Array; turn: Color; rule: RuleConfig } | null {
  try {
    const params = new URLSearchParams(search);
    const bStr = params.get('b');
    const tStr = params.get('t');
    const rId = params.get('r');
    if (!bStr || !rId) return null;

    const baseRule = { ...getRulePreset(rId) };
    if (rId === 'custom') {
      baseRule.id = 'custom';
      baseRule.name = 'Custom Rules';
      baseRule.nameTh = 'กติกากำหนดเอง';
    }
    const flagsStr = params.get('flags');
    if (flagsStr) {
      const f = flagsStr.split(',').map(Number);
      if (f.length >= 12) {
        baseRule.boardSize = f[0] === 10 ? 10 : 8;
        baseRule.orthogonal = f[1] === 1;
        baseRule.forcedCapture = f[2] === 1;
        baseRule.maxCapture = f[3] === 1;
        baseRule.maxCaptureKingPriority = f[4] === 1;
        baseRule.flyingKing = f[5] === 1;
        baseRule.kingMustLandDirectlyBehind = f[6] === 1;
        baseRule.menCaptureBackward = f[7] === 1;
        baseRule.menMoveSideways = f[8] === 1;
        baseRule.menCanCaptureKings = f[9] === 1;
        baseRule.midJumpPromotion = f[10] === 1;
        baseRule.removeCapturedDuringJump = f[11] === 1;
        if (f.length >= 14) {
          baseRule.kingFlyingFirstCapture = f[12] === 1;
          baseRule.kingFlyingChainCapture = f[13] === 1;
        }
      }
    }

    const expectedLen = baseRule.boardSize * baseRule.boardSize;
    if (bStr.length !== expectedLen) return null;

    const board = new Int8Array(expectedLen);
    for (let i = 0; i < expectedLen; i++) {
      board[i] = CHAR_PIECE[bStr[i]] ?? 0;
    }

    const turn: Color = tStr === 'b' ? 'black' : 'red';
    return { board, turn, rule: baseRule };
  } catch {
    return null;
  }
}

export function serializeOthelloStateToQuery(
  board: OthelloBitboard,
  turn: OthelloColor
): string {
  const arr = bitboardToInt8Array(board);
  let bStr = '';
  for (let i = 0; i < 64; i++) {
    bStr += arr[i] === 1 ? 'b' : arr[i] === -1 ? 'w' : '.';
  }
  const params = new URLSearchParams();
  params.set('game', 'othello');
  params.set('b', bStr);
  params.set('t', turn === 'white' ? 'w' : 'b');

  const pLo = normPlayableLo(board);
  const pHi = normPlayableHi(board);
  if (!isStandardPlayableMask(pLo, pHi)) {
    const hexMask =
      pHi.toString(16).padStart(8, '0') + pLo.toString(16).padStart(8, '0');
    params.set('m', hexMask);
  }
  return params.toString();
}

export function deserializeOthelloStateFromSearchParams(
  search: string
): { board: OthelloBitboard; turn: OthelloColor } | null {
  try {
    const params = new URLSearchParams(search);
    if (params.get('game') !== 'othello') return null;
    const bStr = params.get('b');
    const tStr = params.get('t');
    if (!bStr || bStr.length !== 64) return null;

    let playableLo = FULL_MASK_32;
    let playableHi = FULL_MASK_32;
    const mStr = params.get('m');
    if (mStr !== null) {
      if (!/^[0-9a-fA-F]{16}$/.test(mStr)) return null;
      playableHi = parseInt(mStr.slice(0, 8), 16) >>> 0;
      playableLo = parseInt(mStr.slice(8, 16), 16) >>> 0;
    }

    const arr = new Int8Array(64);
    for (let i = 0; i < 64; i++) {
      const ch = bStr[i];
      arr[i] = ch === 'b' ? 1 : ch === 'w' ? -1 : 0;
    }
    const turn: OthelloColor = tStr === 'w' ? 'white' : 'black';
    return { board: int8ArrayToBitboard(arr, playableLo, playableHi), turn };
  } catch {
    return null;
  }
}

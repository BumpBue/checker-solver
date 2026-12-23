import { NextRequest, NextResponse } from 'next/server';
import { searchBestMove } from '@/engine/search';
import { Color, RuleConfig } from '@/engine/types';
import { searchOthello } from '@/engine/othello/search';
import {
  OTHELLO_PRESETS,
  OthelloBitboard,
  OthelloColor,
  OthelloPreset,
} from '@/engine/othello/types';

export const maxDuration = 10;

interface AnalyzeRequestBody {
  game?: unknown;
  board: unknown;
  turn: unknown;
  ruleConfig?: unknown;
  preset?: unknown;
  exactEndgameEmpty?: unknown;
  maxTimeMs?: unknown;
  maxDepth?: unknown;
}

function isValidRuleConfig(rc: unknown): rc is RuleConfig {
  if (!rc || typeof rc !== 'object') return false;
  const r = rc as Record<string, unknown>;
  if (r.boardSize !== 8 && r.boardSize !== 10) return false;
  if (typeof r.forcedCapture !== 'boolean') return false;
  if (typeof r.maxCapture !== 'boolean') return false;
  if (typeof r.flyingKing !== 'boolean') return false;
  if (
    r.kingFlyingFirstCapture !== undefined &&
    typeof r.kingFlyingFirstCapture !== 'boolean'
  ) {
    return false;
  }
  if (
    r.kingFlyingChainCapture !== undefined &&
    typeof r.kingFlyingChainCapture !== 'boolean'
  ) {
    return false;
  }
  if (typeof r.kingMustLandDirectlyBehind !== 'boolean') return false;
  if (typeof r.menCaptureBackward !== 'boolean') return false;
  if (typeof r.menCanCaptureKings !== 'boolean') return false;
  if (typeof r.midJumpPromotion !== 'boolean') return false;
  if (typeof r.removeCapturedDuringJump !== 'boolean') return false;
  if (typeof r.orthogonal !== 'boolean') return false;
  return true;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as AnalyzeRequestBody;

    if (body.game === 'othello') {
      return handleOthelloAnalyze(body);
    }

    if (!isValidRuleConfig(body.ruleConfig)) {
      return NextResponse.json(
        { error: 'Invalid ruleConfig payload' },
        { status: 400 }
      );
    }

    const ruleConfig = body.ruleConfig;
    const expectedLen = ruleConfig.boardSize * ruleConfig.boardSize;

    if (!Array.isArray(body.board) || body.board.length !== expectedLen) {
      return NextResponse.json(
        { error: `Board must be an array of length ${expectedLen}` },
        { status: 400 }
      );
    }

    const board = new Int8Array(expectedLen);
    for (let i = 0; i < expectedLen; i++) {
      const v = body.board[i];
      if (typeof v !== 'number' || !Number.isInteger(v) || v < -2 || v > 2) {
        return NextResponse.json(
          { error: `Invalid piece value at index ${i}` },
          { status: 400 }
        );
      }
      board[i] = v;
    }

    if (body.turn !== 'red' && body.turn !== 'black') {
      return NextResponse.json(
        { error: 'turn must be "red" or "black"' },
        { status: 400 }
      );
    }
    const turn: Color = body.turn;

    const rawTime =
      typeof body.maxTimeMs === 'number' && Number.isFinite(body.maxTimeMs)
        ? body.maxTimeMs
        : 2500;
    const maxTimeMs = Math.max(100, Math.min(5000, Math.round(rawTime)));

    const rawDepth =
      typeof body.maxDepth === 'number' && Number.isFinite(body.maxDepth)
        ? body.maxDepth
        : 12;
    const maxDepth = Math.max(1, Math.min(16, Math.round(rawDepth)));

    const result = searchBestMove(board, turn, ruleConfig, {
      maxTimeMs,
      maxDepth,
    });

    return NextResponse.json({
      bestMove: result.bestMove,
      topMoves: result.topMoves,
      score: result.score,
      depth: result.depth,
      pv: result.pv,
      nodes: result.nodes,
      nps: result.nps,
      timeMs: result.timeMs,
      mateIn: result.mateIn,
    });
  } catch {
    return NextResponse.json(
      { error: 'Malformed JSON request body' },
      { status: 400 }
    );
  }
}

function isValidOthelloBoard(b: unknown): b is OthelloBitboard {
  if (!b || typeof b !== 'object') return false;
  const o = b as Record<string, unknown>;
  if (
    o.playableLo !== undefined &&
    (typeof o.playableLo !== 'number' || !Number.isFinite(o.playableLo))
  ) {
    return false;
  }
  if (
    o.playableHi !== undefined &&
    (typeof o.playableHi !== 'number' || !Number.isFinite(o.playableHi))
  ) {
    return false;
  }
  return (
    typeof o.blackLo === 'number' &&
    Number.isFinite(o.blackLo) &&
    typeof o.blackHi === 'number' &&
    Number.isFinite(o.blackHi) &&
    typeof o.whiteLo === 'number' &&
    Number.isFinite(o.whiteLo) &&
    typeof o.whiteHi === 'number' &&
    Number.isFinite(o.whiteHi)
  );
}

function handleOthelloAnalyze(body: AnalyzeRequestBody) {
  if (!isValidOthelloBoard(body.board)) {
    return NextResponse.json(
      { error: 'Invalid Othello bitboard payload' },
      { status: 400 }
    );
  }
  if (body.turn !== 'black' && body.turn !== 'white') {
    return NextResponse.json(
      { error: 'turn must be "black" or "white"' },
      { status: 400 }
    );
  }

  const preset: OthelloPreset =
    body.preset === 'fast' ||
    body.preset === 'balanced' ||
    body.preset === 'deepest'
      ? body.preset
      : 'balanced';
  const presetCfg = OTHELLO_PRESETS[preset];

  const rawTime =
    typeof body.maxTimeMs === 'number' && Number.isFinite(body.maxTimeMs)
      ? body.maxTimeMs
      : presetCfg.maxTimeMs;
  const maxTimeMs = Math.max(100, Math.min(5000, Math.round(rawTime)));

  const rawDepth =
    typeof body.maxDepth === 'number' && Number.isFinite(body.maxDepth)
      ? body.maxDepth
      : presetCfg.midgameDepth;
  const maxDepth = Math.max(1, Math.min(18, Math.round(rawDepth)));

  const rawExact =
    typeof body.exactEndgameEmpty === 'number' &&
    Number.isFinite(body.exactEndgameEmpty)
      ? body.exactEndgameEmpty
      : presetCfg.exactEndgameEmpty;
  const exactEndgameEmpty = Math.max(0, Math.min(18, Math.round(rawExact)));

  const playableLo =
    typeof body.board.playableLo === 'number'
      ? body.board.playableLo >>> 0
      : 0xffffffff >>> 0;
  const playableHi =
    typeof body.board.playableHi === 'number'
      ? body.board.playableHi >>> 0
      : 0xffffffff >>> 0;

  const bb: OthelloBitboard = {
    blackLo: (body.board.blackLo & playableLo) >>> 0,
    blackHi: (body.board.blackHi & playableHi) >>> 0,
    whiteLo: (body.board.whiteLo & playableLo) >>> 0,
    whiteHi: (body.board.whiteHi & playableHi) >>> 0,
    playableLo,
    playableHi,
  };

  const result = searchOthello(bb, body.turn as OthelloColor, {
    preset,
    maxTimeMs,
    maxDepth,
    exactEndgameEmpty,
  });

  return NextResponse.json(result);
}

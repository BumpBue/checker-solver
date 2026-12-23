import {
  FULL_MASK_32,
  oppositeOthelloColor,
  OthelloBitboard,
  OthelloColor,
} from './types';

export const NOT_A = 0xfefefefe | 0;
export const NOT_H = 0x7f7f7f7f | 0;

export const CORNER_LO = (1 << 0) | (1 << 7); // A1 (0), H1 (7)
export const CORNER_HI = (1 << 24) | (1 << 31); // A8 (56), H8 (63)

export const PASS_MOVE = -1;

export function normPlayableLo(bb: OthelloBitboard): number {
  return bb.playableLo !== undefined ? bb.playableLo >>> 0 : FULL_MASK_32;
}

export function normPlayableHi(bb: OthelloBitboard): number {
  return bb.playableHi !== undefined ? bb.playableHi >>> 0 : FULL_MASK_32;
}

export function isStandardPlayableMask(
  playableLo: number,
  playableHi: number
): boolean {
  return (
    (playableLo >>> 0) === FULL_MASK_32 && (playableHi >>> 0) === FULL_MASK_32
  );
}

export function isSquarePlayable(bb: OthelloBitboard, sq: number): boolean {
  if (sq < 0 || sq > 63) return false;
  if (sq < 32) {
    return (normPlayableLo(bb) & (1 << sq)) !== 0;
  }
  return (normPlayableHi(bb) & (1 << (sq - 32))) !== 0;
}

export function setSquarePlayable(
  bb: OthelloBitboard,
  sq: number,
  playable: boolean
): OthelloBitboard {
  if (sq < 0 || sq > 63) return cloneOthelloBoard(bb);
  let pLo = normPlayableLo(bb);
  let pHi = normPlayableHi(bb);
  let bLo = bb.blackLo >>> 0;
  let bHi = bb.blackHi >>> 0;
  let wLo = bb.whiteLo >>> 0;
  let wHi = bb.whiteHi >>> 0;

  if (sq < 32) {
    const bit = 1 << sq;
    if (playable) {
      pLo = (pLo | bit) >>> 0;
    } else {
      const clear = ~bit;
      pLo = (pLo & clear) >>> 0;
      bLo = (bLo & clear) >>> 0;
      wLo = (wLo & clear) >>> 0;
    }
  } else {
    const bit = 1 << (sq - 32);
    if (playable) {
      pHi = (pHi | bit) >>> 0;
    } else {
      const clear = ~bit;
      pHi = (pHi & clear) >>> 0;
      bHi = (bHi & clear) >>> 0;
      wHi = (wHi & clear) >>> 0;
    }
  }

  return {
    blackLo: bLo,
    blackHi: bHi,
    whiteLo: wLo,
    whiteHi: wHi,
    playableLo: pLo,
    playableHi: pHi,
  };
}

/**
 * Standard Othello 8x8 initial position:
 * Default (mirroredStart=false): D4=White, E4=Black, D5=Black, E5=White.
 * Mirrored (mirroredStart=true): D4=Black, E4=White, D5=White, E5=Black.
 * Black always moves first.
 */
export function createInitialOthelloBoard(
  mirroredStart = false
): OthelloBitboard {
  if (mirroredStart) {
    return {
      blackLo: (1 << 27) >>> 0, // D4
      blackHi: (1 << 4) >>> 0, // E5 (36 - 32 = 4)
      whiteLo: (1 << 28) >>> 0, // E4
      whiteHi: (1 << 3) >>> 0, // D5 (35 - 32 = 3)
      playableLo: FULL_MASK_32,
      playableHi: FULL_MASK_32,
    };
  }
  return {
    blackLo: (1 << 28) >>> 0, // E4
    blackHi: (1 << 3) >>> 0, // D5 (35 - 32 = 3)
    whiteLo: (1 << 27) >>> 0, // D4
    whiteHi: (1 << 4) >>> 0, // E5 (36 - 32 = 4)
    playableLo: FULL_MASK_32,
    playableHi: FULL_MASK_32,
  };
}

export function createEmptyOthelloBoard(
  playableLo: number = FULL_MASK_32,
  playableHi: number = FULL_MASK_32
): OthelloBitboard {
  return {
    blackLo: 0,
    blackHi: 0,
    whiteLo: 0,
    whiteHi: 0,
    playableLo: playableLo >>> 0,
    playableHi: playableHi >>> 0,
  };
}

export function cloneOthelloBoard(bb: OthelloBitboard): OthelloBitboard {
  const pLo = normPlayableLo(bb);
  const pHi = normPlayableHi(bb);
  return {
    blackLo: (bb.blackLo & pLo) >>> 0,
    blackHi: (bb.blackHi & pHi) >>> 0,
    whiteLo: (bb.whiteLo & pLo) >>> 0,
    whiteHi: (bb.whiteHi & pHi) >>> 0,
    playableLo: pLo,
    playableHi: pHi,
  };
}

export function popcount32(x: number): number {
  let v = x | 0;
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

export function popcount64(lo: number, hi: number): number {
  return popcount32(lo) + popcount32(hi);
}

/**
 * Count trailing zeros of a non-zero 32-bit integer (0..31).
 */
export function ctz32(x: number): number {
  return 31 - Math.clz32(x & -x);
}

export function getPlayableCount(bb: OthelloBitboard): number {
  return popcount64(normPlayableLo(bb), normPlayableHi(bb));
}

export function getDiscCounts(bb: OthelloBitboard): {
  black: number;
  white: number;
  empty: number;
} {
  const pLo = normPlayableLo(bb);
  const pHi = normPlayableHi(bb);
  const bLo = bb.blackLo & pLo;
  const bHi = bb.blackHi & pHi;
  const wLo = bb.whiteLo & pLo;
  const wHi = bb.whiteHi & pHi;
  const black = popcount64(bLo, bHi);
  const white = popcount64(wLo, wHi);
  const empty = popcount64(pLo & ~(bLo | wLo), pHi & ~(bHi | wHi));
  return { black, white, empty };
}

export function getSquarePiece(bb: OthelloBitboard, sq: number): 0 | 1 | -1 {
  if (sq < 0 || sq > 63) return 0;
  if (!isSquarePlayable(bb, sq)) return 0;
  if (sq < 32) {
    const bit = 1 << sq;
    if ((bb.blackLo & bit) !== 0) return 1;
    if ((bb.whiteLo & bit) !== 0) return -1;
    return 0;
  }
  const bit = 1 << (sq - 32);
  if ((bb.blackHi & bit) !== 0) return 1;
  if ((bb.whiteHi & bit) !== 0) return -1;
  return 0;
}

export function setSquarePiece(
  bb: OthelloBitboard,
  sq: number,
  piece: 0 | 1 | -1
): OthelloBitboard {
  if (sq < 0 || sq > 63) return cloneOthelloBoard(bb);
  let pLo = normPlayableLo(bb);
  let pHi = normPlayableHi(bb);
  let blackLo = bb.blackLo & pLo;
  let blackHi = bb.blackHi & pHi;
  let whiteLo = bb.whiteLo & pLo;
  let whiteHi = bb.whiteHi & pHi;

  if (sq < 32) {
    const bit = 1 << sq;
    const clear = ~bit;
    if (piece !== 0) pLo |= bit;
    blackLo = (blackLo & clear) | (piece === 1 ? bit : 0);
    whiteLo = (whiteLo & clear) | (piece === -1 ? bit : 0);
  } else {
    const bit = 1 << (sq - 32);
    const clear = ~bit;
    if (piece !== 0) pHi |= bit;
    blackHi = (blackHi & clear) | (piece === 1 ? bit : 0);
    whiteHi = (whiteHi & clear) | (piece === -1 ? bit : 0);
  }
  return {
    blackLo: blackLo >>> 0,
    blackHi: blackHi >>> 0,
    whiteLo: whiteLo >>> 0,
    whiteHi: whiteHi >>> 0,
    playableLo: pLo >>> 0,
    playableHi: pHi >>> 0,
  };
}

export function bitboardToInt8Array(bb: OthelloBitboard): Int8Array {
  const arr = new Int8Array(64);
  const pLo = normPlayableLo(bb);
  const pHi = normPlayableHi(bb);
  let bLo = (bb.blackLo & pLo) | 0;
  while (bLo !== 0) {
    const sq = ctz32(bLo);
    arr[sq] = 1;
    bLo &= bLo - 1;
  }
  let bHi = (bb.blackHi & pHi) | 0;
  while (bHi !== 0) {
    const sq = 32 + ctz32(bHi);
    arr[sq] = 1;
    bHi &= bHi - 1;
  }
  let wLo = (bb.whiteLo & pLo) | 0;
  while (wLo !== 0) {
    const sq = ctz32(wLo);
    arr[sq] = -1;
    wLo &= wLo - 1;
  }
  let wHi = (bb.whiteHi & pHi) | 0;
  while (wHi !== 0) {
    const sq = 32 + ctz32(wHi);
    arr[sq] = -1;
    wHi &= wHi - 1;
  }
  return arr;
}

export function int8ArrayToBitboard(
  arr: ArrayLike<number>,
  playableLo: number = FULL_MASK_32,
  playableHi: number = FULL_MASK_32
): OthelloBitboard {
  let blackLo = 0;
  let blackHi = 0;
  let whiteLo = 0;
  let whiteHi = 0;
  const pLo = playableLo >>> 0;
  const pHi = playableHi >>> 0;

  for (let sq = 0; sq < 64 && sq < arr.length; sq++) {
    const v = arr[sq];
    if (v === 1) {
      if (sq < 32) blackLo |= 1 << sq;
      else blackHi |= 1 << (sq - 32);
    } else if (v === -1) {
      if (sq < 32) whiteLo |= 1 << sq;
      else whiteHi |= 1 << (sq - 32);
    }
  }
  return {
    blackLo: (blackLo & pLo) >>> 0,
    blackHi: (blackHi & pHi) >>> 0,
    whiteLo: (whiteLo & pLo) >>> 0,
    whiteHi: (whiteHi & pHi) >>> 0,
    playableLo: pLo,
    playableHi: pHi,
  };
}

// Reusable 2-element output tuple for allocation-free inner search calls
export interface Mask64 {
  lo: number;
  hi: number;
}

/**
 * Pure 32-bit dual-word 8-direction legal move generator (Dumb7Fill).
 * Mask-aware: Void squares are 0 in `p`, `o`, and `playable`, so rays stop cleanly
 * at Void walls and never land on or cross through Void squares.
 */
export function computeLegalMovesMask(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  out: Mask64,
  playableLo: number = FULL_MASK_32,
  playableHi: number = FULL_MASK_32
): void {
  const emptyLo = ~(pLo | oLo) & playableLo;
  const emptyHi = ~(pHi | oHi) & playableHi;

  const oInnerLo = oLo & 0x7e7e7e7e; // cols B..G
  const oInnerHi = oHi & 0x7e7e7e7e;

  let mLo = 0;
  let mHi = 0;
  let tLo: number;
  let tHi: number;

  // 1. East (+1)
  tLo = ((pLo & NOT_H) << 1) & oInnerLo;
  tHi = ((pHi & NOT_H) << 1) & oInnerHi;
  tLo |= (tLo << 1) & oInnerLo;
  tHi |= (tHi << 1) & oInnerHi;
  tLo |= (tLo << 1) & oInnerLo;
  tHi |= (tHi << 1) & oInnerHi;
  tLo |= (tLo << 1) & oInnerLo;
  tHi |= (tHi << 1) & oInnerHi;
  tLo |= (tLo << 1) & oInnerLo;
  tHi |= (tHi << 1) & oInnerHi;
  tLo |= (tLo << 1) & oInnerLo;
  tHi |= (tHi << 1) & oInnerHi;
  mLo |= (tLo << 1) & NOT_A;
  mHi |= (tHi << 1) & NOT_A;

  // 2. West (-1)
  tLo = ((pLo & NOT_A) >>> 1) & oInnerLo;
  tHi = ((pHi & NOT_A) >>> 1) & oInnerHi;
  tLo |= (tLo >>> 1) & oInnerLo;
  tHi |= (tHi >>> 1) & oInnerHi;
  tLo |= (tLo >>> 1) & oInnerLo;
  tHi |= (tHi >>> 1) & oInnerHi;
  tLo |= (tLo >>> 1) & oInnerLo;
  tHi |= (tHi >>> 1) & oInnerHi;
  tLo |= (tLo >>> 1) & oInnerLo;
  tHi |= (tHi >>> 1) & oInnerHi;
  tLo |= (tLo >>> 1) & oInnerLo;
  tHi |= (tHi >>> 1) & oInnerHi;
  mLo |= (tLo >>> 1) & NOT_H;
  mHi |= (tHi >>> 1) & NOT_H;

  // 3. South (+8)
  tHi = ((pHi << 8) | (pLo >>> 24)) & oHi;
  tLo = (pLo << 8) & oLo;
  tHi |= ((tHi << 8) | (tLo >>> 24)) & oHi;
  tLo |= (tLo << 8) & oLo;
  tHi |= ((tHi << 8) | (tLo >>> 24)) & oHi;
  tLo |= (tLo << 8) & oLo;
  tHi |= ((tHi << 8) | (tLo >>> 24)) & oHi;
  tLo |= (tLo << 8) & oLo;
  tHi |= ((tHi << 8) | (tLo >>> 24)) & oHi;
  tLo |= (tLo << 8) & oLo;
  tHi |= ((tHi << 8) | (tLo >>> 24)) & oHi;
  tLo |= (tLo << 8) & oLo;
  mHi |= (tHi << 8) | (tLo >>> 24);
  mLo |= tLo << 8;

  // 4. North (-8)
  tLo = ((pLo >>> 8) | (pHi << 24)) & oLo;
  tHi = (pHi >>> 8) & oHi;
  tLo |= ((tLo >>> 8) | (tHi << 24)) & oLo;
  tHi |= (tHi >>> 8) & oHi;
  tLo |= ((tLo >>> 8) | (tHi << 24)) & oLo;
  tHi |= (tHi >>> 8) & oHi;
  tLo |= ((tLo >>> 8) | (tHi << 24)) & oLo;
  tHi |= (tHi >>> 8) & oHi;
  tLo |= ((tLo >>> 8) | (tHi << 24)) & oLo;
  tHi |= (tHi >>> 8) & oHi;
  tLo |= ((tLo >>> 8) | (tHi << 24)) & oLo;
  tHi |= (tHi >>> 8) & oHi;
  mLo |= (tLo >>> 8) | (tHi << 24);
  mHi |= tHi >>> 8;

  // 5. South-East (+9)
  {
    const aLo = pLo & NOT_H;
    const aHi = pHi & NOT_H;
    tHi = ((aHi << 9) | (aLo >>> 23)) & oInnerHi;
    tLo = (aLo << 9) & oInnerLo;
    tHi |= ((tHi << 9) | (tLo >>> 23)) & oInnerHi;
    tLo |= (tLo << 9) & oInnerLo;
    tHi |= ((tHi << 9) | (tLo >>> 23)) & oInnerHi;
    tLo |= (tLo << 9) & oInnerLo;
    tHi |= ((tHi << 9) | (tLo >>> 23)) & oInnerHi;
    tLo |= (tLo << 9) & oInnerLo;
    tHi |= ((tHi << 9) | (tLo >>> 23)) & oInnerHi;
    tLo |= (tLo << 9) & oInnerLo;
    tHi |= ((tHi << 9) | (tLo >>> 23)) & oInnerHi;
    tLo |= (tLo << 9) & oInnerLo;
    mHi |= ((tHi << 9) | (tLo >>> 23)) & NOT_A;
    mLo |= (tLo << 9) & NOT_A;
  }

  // 6. North-West (-9)
  {
    const aLo = pLo & NOT_A;
    const aHi = pHi & NOT_A;
    tLo = ((aLo >>> 9) | (aHi << 23)) & oInnerLo;
    tHi = (aHi >>> 9) & oInnerHi;
    tLo |= ((tLo >>> 9) | (tHi << 23)) & oInnerLo;
    tHi |= (tHi >>> 9) & oInnerHi;
    tLo |= ((tLo >>> 9) | (tHi << 23)) & oInnerLo;
    tHi |= (tHi >>> 9) & oInnerHi;
    tLo |= ((tLo >>> 9) | (tHi << 23)) & oInnerLo;
    tHi |= (tHi >>> 9) & oInnerHi;
    tLo |= ((tLo >>> 9) | (tHi << 23)) & oInnerLo;
    tHi |= (tHi >>> 9) & oInnerHi;
    tLo |= ((tLo >>> 9) | (tHi << 23)) & oInnerLo;
    tHi |= (tHi >>> 9) & oInnerHi;
    mLo |= ((tLo >>> 9) | (tHi << 23)) & NOT_H;
    mHi |= (tHi >>> 9) & NOT_H;
  }

  // 7. South-West (+7)
  {
    const aLo = pLo & NOT_A;
    const aHi = pHi & NOT_A;
    tHi = ((aHi << 7) | (aLo >>> 25)) & oInnerHi;
    tLo = (aLo << 7) & oInnerLo;
    tHi |= ((tHi << 7) | (tLo >>> 25)) & oInnerHi;
    tLo |= (tLo << 7) & oInnerLo;
    tHi |= ((tHi << 7) | (tLo >>> 25)) & oInnerHi;
    tLo |= (tLo << 7) & oInnerLo;
    tHi |= ((tHi << 7) | (tLo >>> 25)) & oInnerHi;
    tLo |= (tLo << 7) & oInnerLo;
    tHi |= ((tHi << 7) | (tLo >>> 25)) & oInnerHi;
    tLo |= (tLo << 7) & oInnerLo;
    tHi |= ((tHi << 7) | (tLo >>> 25)) & oInnerHi;
    tLo |= (tLo << 7) & oInnerLo;
    mHi |= ((tHi << 7) | (tLo >>> 25)) & NOT_H;
    mLo |= (tLo << 7) & NOT_H;
  }

  // 8. North-East (-7)
  {
    const aLo = pLo & NOT_H;
    const aHi = pHi & NOT_H;
    tLo = ((aLo >>> 7) | (aHi << 25)) & oInnerLo;
    tHi = (aHi >>> 7) & oInnerHi;
    tLo |= ((tLo >>> 7) | (tHi << 25)) & oInnerLo;
    tHi |= (tHi >>> 7) & oInnerHi;
    tLo |= ((tLo >>> 7) | (tHi << 25)) & oInnerLo;
    tHi |= (tHi >>> 7) & oInnerHi;
    tLo |= ((tLo >>> 7) | (tHi << 25)) & oInnerLo;
    tHi |= (tHi >>> 7) & oInnerHi;
    tLo |= ((tLo >>> 7) | (tHi << 25)) & oInnerLo;
    tHi |= (tHi >>> 7) & oInnerHi;
    tLo |= ((tLo >>> 7) | (tHi << 25)) & oInnerLo;
    tHi |= (tHi >>> 7) & oInnerHi;
    mLo |= ((tLo >>> 7) | (tHi << 25)) & NOT_A;
    mHi |= (tHi >>> 7) & NOT_A;
  }

  out.lo = (mLo & emptyLo) >>> 0;
  out.hi = (mHi & emptyHi) >>> 0;
}

/**
 * Pure 32-bit dual-word flip mask calculation for placing a disc at `sq` (0..63).
 * Writes flipped opponent disc bits into `out` (does NOT include `sq` itself).
 * Because Void squares have 0 in both `p` and `o`, rays stop cleanly at Void walls.
 */
export function computeFlipMask(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  sq: number,
  out: Mask64
): void {
  const mLoInit = sq < 32 ? 1 << sq : 0;
  const mHiInit = sq >= 32 ? 1 << (sq - 32) : 0;

  let flipLo = 0;
  let flipHi = 0;
  let cLo: number;
  let cHi: number;
  let nLo: number;
  let nHi: number;

  // 1. East (+1)
  if (sq < 32) {
    cLo = 0;
    nLo = ((mLoInit & NOT_H) << 1) & oLo;
    while (nLo !== 0) {
      cLo |= nLo;
      nLo = (nLo & NOT_H) << 1;
      if ((nLo & pLo) !== 0) {
        flipLo |= cLo;
        break;
      }
      nLo &= oLo;
    }
  } else {
    cHi = 0;
    nHi = ((mHiInit & NOT_H) << 1) & oHi;
    while (nHi !== 0) {
      cHi |= nHi;
      nHi = (nHi & NOT_H) << 1;
      if ((nHi & pHi) !== 0) {
        flipHi |= cHi;
        break;
      }
      nHi &= oHi;
    }
  }

  // 2. West (-1)
  if (sq < 32) {
    cLo = 0;
    nLo = ((mLoInit & NOT_A) >>> 1) & oLo;
    while (nLo !== 0) {
      cLo |= nLo;
      nLo = (nLo & NOT_A) >>> 1;
      if ((nLo & pLo) !== 0) {
        flipLo |= cLo;
        break;
      }
      nLo &= oLo;
    }
  } else {
    cHi = 0;
    nHi = ((mHiInit & NOT_A) >>> 1) & oHi;
    while (nHi !== 0) {
      cHi |= nHi;
      nHi = (nHi & NOT_A) >>> 1;
      if ((nHi & pHi) !== 0) {
        flipHi |= cHi;
        break;
      }
      nHi &= oHi;
    }
  }

  // 3. South (+8)
  cLo = 0;
  cHi = 0;
  nHi = ((mHiInit << 8) | (mLoInit >>> 24)) & oHi;
  nLo = (mLoInit << 8) & oLo;
  while ((nLo | nHi) !== 0) {
    cLo |= nLo;
    cHi |= nHi;
    nHi = (nHi << 8) | (nLo >>> 24);
    nLo = nLo << 8;
    if (((nLo & pLo) | (nHi & pHi)) !== 0) {
      flipLo |= cLo;
      flipHi |= cHi;
      break;
    }
    nLo &= oLo;
    nHi &= oHi;
  }

  // 4. North (-8)
  cLo = 0;
  cHi = 0;
  nLo = ((mLoInit >>> 8) | (mHiInit << 24)) & oLo;
  nHi = (mHiInit >>> 8) & oHi;
  while ((nLo | nHi) !== 0) {
    cLo |= nLo;
    cHi |= nHi;
    nLo = (nLo >>> 8) | (nHi << 24);
    nHi = nHi >>> 8;
    if (((nLo & pLo) | (nHi & pHi)) !== 0) {
      flipLo |= cLo;
      flipHi |= cHi;
      break;
    }
    nLo &= oLo;
    nHi &= oHi;
  }

  // 5. South-East (+9)
  cLo = 0;
  cHi = 0;
  {
    const aLo = mLoInit & NOT_H;
    const aHi = mHiInit & NOT_H;
    nHi = ((aHi << 9) | (aLo >>> 23)) & oHi;
    nLo = (aLo << 9) & oLo;
    while ((nLo | nHi) !== 0) {
      cLo |= nLo;
      cHi |= nHi;
      const bLo = nLo & NOT_H;
      const bHi = nHi & NOT_H;
      nHi = (bHi << 9) | (bLo >>> 23);
      nLo = bLo << 9;
      if (((nLo & pLo) | (nHi & pHi)) !== 0) {
        flipLo |= cLo;
        flipHi |= cHi;
        break;
      }
      nLo &= oLo;
      nHi &= oHi;
    }
  }

  // 6. North-West (-9)
  cLo = 0;
  cHi = 0;
  {
    const aLo = mLoInit & NOT_A;
    const aHi = mHiInit & NOT_A;
    nLo = ((aLo >>> 9) | (aHi << 23)) & oLo;
    nHi = (aHi >>> 9) & oHi;
    while ((nLo | nHi) !== 0) {
      cLo |= nLo;
      cHi |= nHi;
      const bLo = nLo & NOT_A;
      const bHi = nHi & NOT_A;
      nLo = (bLo >>> 9) | (bHi << 23);
      nHi = bHi >>> 9;
      if (((nLo & pLo) | (nHi & pHi)) !== 0) {
        flipLo |= cLo;
        flipHi |= cHi;
        break;
      }
      nLo &= oLo;
      nHi &= oHi;
    }
  }

  // 7. South-West (+7)
  cLo = 0;
  cHi = 0;
  {
    const aLo = mLoInit & NOT_A;
    const aHi = mHiInit & NOT_A;
    nHi = ((aHi << 7) | (aLo >>> 25)) & oHi;
    nLo = (aLo << 7) & oLo;
    while ((nLo | nHi) !== 0) {
      cLo |= nLo;
      cHi |= nHi;
      const bLo = nLo & NOT_A;
      const bHi = nHi & NOT_A;
      nHi = (bHi << 7) | (bLo >>> 25);
      nLo = bLo << 7;
      if (((nLo & pLo) | (nHi & pHi)) !== 0) {
        flipLo |= cLo;
        flipHi |= cHi;
        break;
      }
      nLo &= oLo;
      nHi &= oHi;
    }
  }

  // 8. North-East (-7)
  cLo = 0;
  cHi = 0;
  {
    const aLo = mLoInit & NOT_H;
    const aHi = mHiInit & NOT_H;
    nLo = ((aLo >>> 7) | (aHi << 25)) & oLo;
    nHi = (aHi >>> 7) & oHi;
    while ((nLo | nHi) !== 0) {
      cLo |= nLo;
      cHi |= nHi;
      const bLo = nLo & NOT_H;
      const bHi = nHi & NOT_H;
      nLo = (bLo >>> 7) | (bHi << 25);
      nHi = bHi >>> 7;
      if (((nLo & pLo) | (nHi & pHi)) !== 0) {
        flipLo |= cLo;
        flipHi |= cHi;
        break;
      }
      nLo &= oLo;
      nHi &= oHi;
    }
  }

  out.lo = flipLo >>> 0;
  out.hi = flipHi >>> 0;
}

export function getPlayerMasks(
  bb: OthelloBitboard,
  turn: OthelloColor
): {
  pLo: number;
  pHi: number;
  oLo: number;
  oHi: number;
  playableLo: number;
  playableHi: number;
} {
  const playableLo = normPlayableLo(bb);
  const playableHi = normPlayableHi(bb);
  if (turn === 'black') {
    return {
      pLo: (bb.blackLo & playableLo) | 0,
      pHi: (bb.blackHi & playableHi) | 0,
      oLo: (bb.whiteLo & playableLo) | 0,
      oHi: (bb.whiteHi & playableHi) | 0,
      playableLo,
      playableHi,
    };
  }
  return {
    pLo: (bb.whiteLo & playableLo) | 0,
    pHi: (bb.whiteHi & playableHi) | 0,
    oLo: (bb.blackLo & playableLo) | 0,
    oHi: (bb.blackHi & playableHi) | 0,
    playableLo,
    playableHi,
  };
}

export function getLegalMoves(bb: OthelloBitboard, turn: OthelloColor): number[] {
  const { pLo, pHi, oLo, oHi, playableLo, playableHi } = getPlayerMasks(bb, turn);
  const mask: Mask64 = { lo: 0, hi: 0 };
  computeLegalMovesMask(pLo, pHi, oLo, oHi, mask, playableLo, playableHi);
  return maskToSquares(mask.lo, mask.hi);
}

export function maskToSquares(lo: number, hi: number): number[] {
  const res: number[] = [];
  let l = lo | 0;
  while (l !== 0) {
    res.push(ctz32(l));
    l &= l - 1;
  }
  let h = hi | 0;
  while (h !== 0) {
    res.push(32 + ctz32(h));
    h &= h - 1;
  }
  return res;
}

export function getFlippedSquares(
  bb: OthelloBitboard,
  turn: OthelloColor,
  sq: number
): number[] {
  if (sq < 0 || sq > 63) return [];
  if (!isSquarePlayable(bb, sq)) return [];
  if (getSquarePiece(bb, sq) !== 0) return [];
  const { pLo, pHi, oLo, oHi } = getPlayerMasks(bb, turn);
  const flip: Mask64 = { lo: 0, hi: 0 };
  computeFlipMask(pLo, pHi, oLo, oHi, sq, flip);
  return maskToSquares(flip.lo, flip.hi);
}

export interface ApplyOthelloMoveResult {
  board: OthelloBitboard;
  flippedSquares: number[];
  nextTurn: OthelloColor;
  passed: boolean;
  gameOver: boolean;
}

/**
 * Applies a legal move for `turn` at `sq`.
 * Preserves the board's 64-bit playable mask and automatically handles PASS
 * and Game Over on irregular/custom board shapes.
 */
export function applyOthelloMove(
  bb: OthelloBitboard,
  turn: OthelloColor,
  sq: number
): ApplyOthelloMoveResult | null {
  if (sq < 0 || sq > 63) return null;
  if (!isSquarePlayable(bb, sq)) return null;
  if (getSquarePiece(bb, sq) !== 0) return null;

  const { pLo, pHi, oLo, oHi, playableLo, playableHi } = getPlayerMasks(bb, turn);
  const flip: Mask64 = { lo: 0, hi: 0 };
  computeFlipMask(pLo, pHi, oLo, oHi, sq, flip);
  if ((flip.lo | flip.hi) === 0) return null;

  const moveLo = sq < 32 ? 1 << sq : 0;
  const moveHi = sq >= 32 ? 1 << (sq - 32) : 0;

  const newPLo = (pLo | moveLo | flip.lo) >>> 0;
  const newPHi = (pHi | moveHi | flip.hi) >>> 0;
  const newOLo = (oLo & ~flip.lo) >>> 0;
  const newOHi = (oHi & ~flip.hi) >>> 0;

  const nextBoard: OthelloBitboard =
    turn === 'black'
      ? {
          blackLo: newPLo,
          blackHi: newPHi,
          whiteLo: newOLo,
          whiteHi: newOHi,
          playableLo,
          playableHi,
        }
      : {
          blackLo: newOLo,
          blackHi: newOHi,
          whiteLo: newPLo,
          whiteHi: newPHi,
          playableLo,
          playableHi,
        };

  const oppMask: Mask64 = { lo: 0, hi: 0 };
  computeLegalMovesMask(newOLo, newOHi, newPLo, newPHi, oppMask, playableLo, playableHi);

  const oppColor = oppositeOthelloColor(turn);
  let nextTurn: OthelloColor = oppColor;
  let passed = false;
  let gameOver = false;

  if ((oppMask.lo | oppMask.hi) === 0) {
    // Opponent has no moves — check if current player can move again
    const selfMask: Mask64 = { lo: 0, hi: 0 };
    computeLegalMovesMask(newPLo, newPHi, newOLo, newOHi, selfMask, playableLo, playableHi);
    if ((selfMask.lo | selfMask.hi) === 0) {
      gameOver = true;
    } else {
      passed = true;
      nextTurn = turn;
    }
  }

  return {
    board: nextBoard,
    flippedSquares: maskToSquares(flip.lo, flip.hi),
    nextTurn,
    passed,
    gameOver,
  };
}

export function isOthelloGameOver(bb: OthelloBitboard): boolean {
  const pLo = normPlayableLo(bb);
  const pHi = normPlayableHi(bb);
  const bLo = bb.blackLo & pLo;
  const bHi = bb.blackHi & pHi;
  const wLo = bb.whiteLo & pLo;
  const wHi = bb.whiteHi & pHi;

  const m1: Mask64 = { lo: 0, hi: 0 };
  computeLegalMovesMask(bLo, bHi, wLo, wHi, m1, pLo, pHi);
  if ((m1.lo | m1.hi) !== 0) return false;
  const m2: Mask64 = { lo: 0, hi: 0 };
  computeLegalMovesMask(wLo, wHi, bLo, bHi, m2, pLo, pHi);
  return (m2.lo | m2.hi) === 0;
}

const COLS = 'ABCDEFGH';

export function formatOthelloSquare(sq: number): string {
  if (sq === PASS_MOVE) return 'PASS';
  if (sq < 0 || sq > 63) return '--';
  const row = sq >> 3;
  const col = sq & 7;
  return `${COLS[col]}${row + 1}`;
}

export function parseOthelloSquare(notation: string): number | null {
  const s = notation.trim().toUpperCase();
  if (s === 'PASS') return PASS_MOVE;
  if (s.length !== 2) return null;
  const col = COLS.indexOf(s[0]);
  const row = Number(s[1]) - 1;
  if (col < 0 || col > 7 || !Number.isInteger(row) || row < 0 || row > 7) {
    return null;
  }
  return row * 8 + col;
}

import { oppositeOthelloColor, OthelloBitboard, OthelloColor } from './types';

export const NOT_A = 0xfefefefe | 0;
export const NOT_H = 0x7f7f7f7f | 0;

export const CORNER_LO = (1 << 0) | (1 << 7); // A1 (0), H1 (7)
export const CORNER_HI = (1 << 24) | (1 << 31); // A8 (56), H8 (63)

export const PASS_MOVE = -1;

/**
 * Standard Othello 8x8 initial position:
 * D4 (27) = White, E4 (28) = Black, D5 (35) = Black, E5 (36) = White.
 * Black always moves first.
 */
export function createInitialOthelloBoard(): OthelloBitboard {
  return {
    blackLo: (1 << 28) >>> 0, // E4
    blackHi: (1 << 3) >>> 0, // D5 (35 - 32 = 3)
    whiteLo: (1 << 27) >>> 0, // D4
    whiteHi: (1 << 4) >>> 0, // E5 (36 - 32 = 4)
  };
}

export function createEmptyOthelloBoard(): OthelloBitboard {
  return {
    blackLo: 0,
    blackHi: 0,
    whiteLo: 0,
    whiteHi: 0,
  };
}

export function cloneOthelloBoard(bb: OthelloBitboard): OthelloBitboard {
  return {
    blackLo: bb.blackLo >>> 0,
    blackHi: bb.blackHi >>> 0,
    whiteLo: bb.whiteLo >>> 0,
    whiteHi: bb.whiteHi >>> 0,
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

export function getDiscCounts(bb: OthelloBitboard): {
  black: number;
  white: number;
  empty: number;
} {
  const black = popcount64(bb.blackLo, bb.blackHi);
  const white = popcount64(bb.whiteLo, bb.whiteHi);
  return { black, white, empty: 64 - black - white };
}

export function getSquarePiece(bb: OthelloBitboard, sq: number): 0 | 1 | -1 {
  if (sq < 0 || sq > 63) return 0;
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
  let { blackLo, blackHi, whiteLo, whiteHi } = bb;
  if (sq < 32) {
    const bit = 1 << sq;
    const clear = ~bit;
    blackLo = (blackLo & clear) | (piece === 1 ? bit : 0);
    whiteLo = (whiteLo & clear) | (piece === -1 ? bit : 0);
  } else {
    const bit = 1 << (sq - 32);
    const clear = ~bit;
    blackHi = (blackHi & clear) | (piece === 1 ? bit : 0);
    whiteHi = (whiteHi & clear) | (piece === -1 ? bit : 0);
  }
  return {
    blackLo: blackLo >>> 0,
    blackHi: blackHi >>> 0,
    whiteLo: whiteLo >>> 0,
    whiteHi: whiteHi >>> 0,
  };
}

export function bitboardToInt8Array(bb: OthelloBitboard): Int8Array {
  const arr = new Int8Array(64);
  let bLo = bb.blackLo | 0;
  while (bLo !== 0) {
    const sq = ctz32(bLo);
    arr[sq] = 1;
    bLo &= bLo - 1;
  }
  let bHi = bb.blackHi | 0;
  while (bHi !== 0) {
    const sq = 32 + ctz32(bHi);
    arr[sq] = 1;
    bHi &= bHi - 1;
  }
  let wLo = bb.whiteLo | 0;
  while (wLo !== 0) {
    const sq = ctz32(wLo);
    arr[sq] = -1;
    wLo &= wLo - 1;
  }
  let wHi = bb.whiteHi | 0;
  while (wHi !== 0) {
    const sq = 32 + ctz32(wHi);
    arr[sq] = -1;
    wHi &= wHi - 1;
  }
  return arr;
}

export function int8ArrayToBitboard(arr: ArrayLike<number>): OthelloBitboard {
  let blackLo = 0;
  let blackHi = 0;
  let whiteLo = 0;
  let whiteHi = 0;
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
    blackLo: blackLo >>> 0,
    blackHi: blackHi >>> 0,
    whiteLo: whiteLo >>> 0,
    whiteHi: whiteHi >>> 0,
  };
}

// Reusable 2-element output tuple for allocation-free inner search calls
export interface Mask64 {
  lo: number;
  hi: number;
}

/**
 * Pure 32-bit dual-word 8-direction legal move generator (Dumb7Fill).
 * Zero BigInt, zero heap allocation when writing into `out`.
 */
export function computeLegalMovesMask(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  out: Mask64
): void {
  const emptyLo = ~(pLo | oLo);
  const emptyHi = ~(pHi | oHi);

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
): { pLo: number; pHi: number; oLo: number; oHi: number } {
  if (turn === 'black') {
    return {
      pLo: bb.blackLo | 0,
      pHi: bb.blackHi | 0,
      oLo: bb.whiteLo | 0,
      oHi: bb.whiteHi | 0,
    };
  }
  return {
    pLo: bb.whiteLo | 0,
    pHi: bb.whiteHi | 0,
    oLo: bb.blackLo | 0,
    oHi: bb.blackHi | 0,
  };
}

export function getLegalMoves(bb: OthelloBitboard, turn: OthelloColor): number[] {
  const { pLo, pHi, oLo, oHi } = getPlayerMasks(bb, turn);
  const mask: Mask64 = { lo: 0, hi: 0 };
  computeLegalMovesMask(pLo, pHi, oLo, oHi, mask);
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
 * Automatically handles PASS (if opponent has 0 legal moves while `turn` still has moves)
 * and Game Over (when neither player has legal moves).
 */
export function applyOthelloMove(
  bb: OthelloBitboard,
  turn: OthelloColor,
  sq: number
): ApplyOthelloMoveResult | null {
  if (sq < 0 || sq > 63) return null;
  if (getSquarePiece(bb, sq) !== 0) return null;

  const { pLo, pHi, oLo, oHi } = getPlayerMasks(bb, turn);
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
      ? { blackLo: newPLo, blackHi: newPHi, whiteLo: newOLo, whiteHi: newOHi }
      : { blackLo: newOLo, blackHi: newOHi, whiteLo: newPLo, whiteHi: newPHi };

  const oppMask: Mask64 = { lo: 0, hi: 0 };
  computeLegalMovesMask(newOLo, newOHi, newPLo, newPHi, oppMask);

  const oppColor = oppositeOthelloColor(turn);
  let nextTurn: OthelloColor = oppColor;
  let passed = false;
  let gameOver = false;

  if ((oppMask.lo | oppMask.hi) === 0) {
    // Opponent has no moves — check if current player can move again
    const selfMask: Mask64 = { lo: 0, hi: 0 };
    computeLegalMovesMask(newPLo, newPHi, newOLo, newOHi, selfMask);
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
  const m1: Mask64 = { lo: 0, hi: 0 };
  computeLegalMovesMask(bb.blackLo, bb.blackHi, bb.whiteLo, bb.whiteHi, m1);
  if ((m1.lo | m1.hi) !== 0) return false;
  const m2: Mask64 = { lo: 0, hi: 0 };
  computeLegalMovesMask(bb.whiteLo, bb.whiteHi, bb.blackLo, bb.blackHi, m2);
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

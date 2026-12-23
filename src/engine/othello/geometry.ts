import {
  ctz32,
  isStandardPlayableMask,
  Mask64,
  NOT_A,
  NOT_H,
  popcount64,
} from './bitboard';
import { FULL_MASK_32 } from './types';

// 8 dihedral symmetries of an 8x8 board (D_8)
// sym 0..3: rotations 0, 90, 180, 270
// sym 4..7: horizontal flip + rotations 0, 90, 180, 270
export const SYM_MAP: Uint8Array[] = [];
export const INV_SYM_MAP: Uint8Array[] = [];

for (let sym = 0; sym < 8; sym++) {
  const fwd = new Uint8Array(64);
  const inv = new Uint8Array(64);
  for (let sq = 0; sq < 64; sq++) {
    let r = sq >> 3;
    let c = sq & 7;
    if (sym >= 4) c = 7 - c;
    const rot = sym & 3;
    for (let k = 0; k < rot; k++) {
      const nr = c;
      const nc = 7 - r;
      r = nr;
      c = nc;
    }
    const dst = (r << 3) | c;
    fwd[sq] = dst;
    inv[dst] = sq;
  }
  SYM_MAP.push(fwd);
  INV_SYM_MAP.push(inv);
}

export function transformSingleMask(
  lo: number,
  hi: number,
  sym: number
): [number, number] {
  if (sym === 0) return [lo >>> 0, hi >>> 0];
  const map = SYM_MAP[sym];
  let nLo = 0;
  let nHi = 0;

  let m = lo | 0;
  while (m !== 0) {
    const dst = map[ctz32(m)];
    if (dst < 32) nLo |= 1 << dst;
    else nHi |= 1 << (dst - 32);
    m &= m - 1;
  }
  m = hi | 0;
  while (m !== 0) {
    const dst = map[32 + ctz32(m)];
    if (dst < 32) nLo |= 1 << dst;
    else nHi |= 1 << (dst - 32);
    m &= m - 1;
  }
  return [nLo >>> 0, nHi >>> 0];
}

export function transformMasks(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  sym: number
): [number, number, number, number] {
  if (sym === 0) return [pLo >>> 0, pHi >>> 0, oLo >>> 0, oHi >>> 0];
  const [npLo, npHi] = transformSingleMask(pLo, pHi, sym);
  const [noLo, noHi] = transformSingleMask(oLo, oHi, sym);
  return [npLo, npHi, noLo, noHi];
}

const ALL_8_SYMMETRIES = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]);

export function canonicalizePosition(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  allowedSymmetries: Uint8Array = ALL_8_SYMMETRIES
): { key: string; sym: number } {
  let bestKey = '';
  let bestSym = 0;

  for (let i = 0; i < allowedSymmetries.length; i++) {
    const sym = allowedSymmetries[i];
    const [tpLo, tpHi, toLo, toHi] = transformMasks(pLo, pHi, oLo, oHi, sym);
    const key = `${tpLo.toString(36)},${tpHi.toString(36)},${toLo.toString(36)},${toHi.toString(36)}`;
    if (i === 0 || key < bestKey) {
      bestKey = key;
      bestSym = sym;
    }
  }
  return { key: bestKey, sym: bestSym };
}

export interface LineSegmentMask {
  axis: number; // 0=Horiz, 1=Vert, 2=Diag \, 3=Anti-Diag /
  lo: number;
  hi: number;
}

export interface BoardGeometry {
  playableLo: number;
  playableHi: number;
  playableCount: number;
  isStandard64: boolean;

  // Deterministic 64-bit hash of the playable mask for TT isolation
  maskHashLo: number;
  maskHashHi: number;

  // True Unflippable Corners (blocked on >= 1 side across all 4 axes)
  cornerLo: number;
  cornerHi: number;
  cornerSquares: Uint8Array;

  // Dynamic C-square & X-square danger masks indexed per True Corner i = 0..cornerSquares.length-1
  cDangerLo: Uint32Array;
  cDangerHi: Uint32Array;
  xDangerLo: Uint32Array;
  xDangerHi: Uint32Array;

  // Per-square parent True Corner bitmasks (for dynamic move ordering)
  parentCornerLo: Uint32Array; // length 64
  parentCornerHi: Uint32Array; // length 64

  // Wall-adjacent safe edge squares & sweet interior squares
  edgeLo: number;
  edgeHi: number;
  interiorLo: number;
  interiorHi: number;

  // 4-axis immediate wall-protection masks:
  // wallProtectedLo/Hi[axis] has bit sq = 1 iff at least one immediate neighbor of sq along `axis` is Void or off-board
  wallProtectedLo: Uint32Array; // length 4
  wallProtectedHi: Uint32Array; // length 4

  // Maximal contiguous playable segments of length >= 3 along each axis (for full-line stability detection)
  segments: LineSegmentMask[];

  // Dynamic static move-ordering priority table (-45..+100) tailored to this mask
  staticPriority: Int8Array;

  // Subset of D_8 symmetries (always containing 0) that leave (playableLo, playableHi) invariant
  validSymmetries: Uint8Array;
}

const AXES: ReadonlyArray<readonly [number, number]> = [
  [0, 1], // 0: Horizontal (E / W)
  [1, 0], // 1: Vertical (S / N)
  [1, 1], // 2: Main Diagonal \ (SE / NW)
  [1, -1], // 3: Anti-Diagonal / (SW / NE)
];

function mixHash32(a: number, b: number): number {
  let h = (a ^ 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (b ^ 0xc2b2ae35), 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

export function computeBoardGeometry(
  rawPlayableLo: number = FULL_MASK_32,
  rawPlayableHi: number = FULL_MASK_32
): BoardGeometry {
  const playableLo = rawPlayableLo >>> 0;
  const playableHi = rawPlayableHi >>> 0;
  const playableCount = popcount64(playableLo, playableHi);
  const isStandard64 = isStandardPlayableMask(playableLo, playableHi);

  const isPlayableRC = (r: number, c: number): boolean => {
    if (r < 0 || r > 7 || c < 0 || c > 7) return false;
    const sq = (r << 3) | c;
    if (sq < 32) return (playableLo & (1 << sq)) !== 0;
    return (playableHi & (1 << (sq - 32))) !== 0;
  };

  // 1. Compute 4-axis wall-protection masks and True Unflippable Corners
  const wallProtectedLo = new Uint32Array(4);
  const wallProtectedHi = new Uint32Array(4);
  let cornerLo = 0;
  let cornerHi = 0;
  const cornersList: number[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (!isPlayableRC(r, c)) continue;
      const sq = (r << 3) | c;
      const isLo = sq < 32;
      const bit = isLo ? 1 << sq : 1 << (sq - 32);

      let protectedAxes = 0;
      for (let a = 0; a < 4; a++) {
        const [dr, dc] = AXES[a];
        const blockedNeg = !isPlayableRC(r - dr, c - dc);
        const blockedPos = !isPlayableRC(r + dr, c + dc);
        if (blockedNeg || blockedPos) {
          protectedAxes++;
          if (isLo) wallProtectedLo[a] = (wallProtectedLo[a] | bit) >>> 0;
          else wallProtectedHi[a] = (wallProtectedHi[a] | bit) >>> 0;
        }
      }

      if (protectedAxes === 4) {
        cornersList.push(sq);
        if (isLo) cornerLo = (cornerLo | bit) >>> 0;
        else cornerHi = (cornerHi | bit) >>> 0;
      }
    }
  }

  const cornerSquares = new Uint8Array(cornersList);
  const isCornerSq = (sq: number): boolean =>
    sq < 32
      ? (cornerLo & (1 << sq)) !== 0
      : (cornerHi & (1 << (sq - 32))) !== 0;

  // 2. Dynamic C-square & X-square danger masks per True Corner
  const cDangerLo = new Uint32Array(cornerSquares.length);
  const cDangerHi = new Uint32Array(cornerSquares.length);
  const xDangerLo = new Uint32Array(cornerSquares.length);
  const xDangerHi = new Uint32Array(cornerSquares.length);
  const parentCornerLo = new Uint32Array(64);
  const parentCornerHi = new Uint32Array(64);

  let allDangerLo = 0;
  let allDangerHi = 0;

  for (let i = 0; i < cornerSquares.length; i++) {
    const cSq = cornerSquares[i];
    const cr = cSq >> 3;
    const cc = cSq & 7;
    const cBitLo = cSq < 32 ? 1 << cSq : 0;
    const cBitHi = cSq >= 32 ? 1 << (cSq - 32) : 0;

    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = cr + dr;
        const nc = cc + dc;
        if (!isPlayableRC(nr, nc)) continue;
        const nSq = (nr << 3) | nc;
        if (isCornerSq(nSq)) continue;

        // Only classify as a C/X feeder danger if an opponent can actually bracket through nSq into cSq
        // i.e. the square opposite cSq across nSq (cr + 2*dr, cc + 2*dc) is playable!
        // (Or in standard Othello, B1->C1 is playable, B2->C3 is playable, A2->A3 is playable.)
        const canFeedCorner = isPlayableRC(cr + 2 * dr, cc + 2 * dc);
        if (!canFeedCorner) continue;

        const nBitLo = nSq < 32 ? 1 << nSq : 0;
        const nBitHi = nSq >= 32 ? 1 << (nSq - 32) : 0;
        const isDiag = dr !== 0 && dc !== 0;

        if (isDiag) {
          xDangerLo[i] = (xDangerLo[i] | nBitLo) >>> 0;
          xDangerHi[i] = (xDangerHi[i] | nBitHi) >>> 0;
        } else {
          cDangerLo[i] = (cDangerLo[i] | nBitLo) >>> 0;
          cDangerHi[i] = (cDangerHi[i] | nBitHi) >>> 0;
        }

        allDangerLo = (allDangerLo | nBitLo) >>> 0;
        allDangerHi = (allDangerHi | nBitHi) >>> 0;
        parentCornerLo[nSq] = (parentCornerLo[nSq] | cBitLo) >>> 0;
        parentCornerHi[nSq] = (parentCornerHi[nSq] | cBitHi) >>> 0;
      }
    }
  }

  // 3. Wall-adjacent safe edge squares & sweet interior squares
  let edgeLo = 0;
  let edgeHi = 0;
  let interiorLo = 0;
  let interiorHi = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (!isPlayableRC(r, c)) continue;
      const sq = (r << 3) | c;
      if (isCornerSq(sq)) continue;

      const isLo = sq < 32;
      const bit = isLo ? 1 << sq : 1 << (sq - 32);
      const isDanger = isLo
        ? (allDangerLo & bit) !== 0
        : (allDangerHi & bit) !== 0;

      // Orthogonally adjacent to a wall/Void
      const orthoWall =
        !isPlayableRC(r - 1, c) ||
        !isPlayableRC(r + 1, c) ||
        !isPlayableRC(r, c - 1) ||
        !isPlayableRC(r, c + 1);

      if (orthoWall) {
        if (!isDanger) {
          if (isLo) edgeLo = (edgeLo | bit) >>> 0;
          else edgeHi = (edgeHi | bit) >>> 0;
        }
      } else if (!isDanger) {
        if (isLo) interiorLo = (interiorLo | bit) >>> 0;
        else interiorHi = (interiorHi | bit) >>> 0;
      }
    }
  }

  // 4. Maximal contiguous playable segments of length >= 3 along each axis
  const segments: LineSegmentMask[] = [];
  for (let a = 0; a < 4; a++) {
    const [dr, dc] = AXES[a];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (!isPlayableRC(r, c)) continue;
        // Start of a maximal segment iff predecessor (r - dr, c - dc) is NOT playable
        if (isPlayableRC(r - dr, c - dc)) continue;

        let len = 0;
        let sLo = 0;
        let sHi = 0;
        let cr = r;
        let cc = c;
        while (isPlayableRC(cr, cc)) {
          const sq = (cr << 3) | cc;
          if (sq < 32) sLo |= 1 << sq;
          else sHi |= 1 << (sq - 32);
          len++;
          cr += dr;
          cc += dc;
        }
        if (len >= 3) {
          segments.push({
            axis: a,
            lo: sLo >>> 0,
            hi: sHi >>> 0,
          });
        }
      }
    }
  }

  // 5. Dynamic move-ordering static priority table
  const staticPriority = new Int8Array(64);
  for (let sq = 0; sq < 64; sq++) {
    const r = sq >> 3;
    const c = sq & 7;
    if (!isPlayableRC(r, c)) {
      staticPriority[sq] = -100;
      continue;
    }
    if (isCornerSq(sq)) {
      staticPriority[sq] = 100;
      continue;
    }
    const isLo = sq < 32;
    const bit = isLo ? 1 << sq : 1 << (sq - 32);

    let inX = false;
    let inC = false;
    for (let i = 0; i < cornerSquares.length; i++) {
      if (isLo ? (xDangerLo[i] & bit) !== 0 : (xDangerHi[i] & bit) !== 0) {
        inX = true;
      }
      if (isLo ? (cDangerLo[i] & bit) !== 0 : (cDangerHi[i] & bit) !== 0) {
        inC = true;
      }
    }

    if (inX) {
      staticPriority[sq] = -45;
    } else if (inC) {
      staticPriority[sq] = -25;
    } else if (isLo ? (edgeLo & bit) !== 0 : (edgeHi & bit) !== 0) {
      staticPriority[sq] = 20;
    } else if (isLo ? (interiorLo & bit) !== 0 : (interiorHi & bit) !== 0) {
      // Slight preference for central sweet-16 coordinates
      const distCenter = Math.abs(r - 3.5) + Math.abs(c - 3.5);
      staticPriority[sq] = distCenter <= 2.5 ? 10 : 14;
    } else {
      staticPriority[sq] = 4;
    }
  }

  // 6. Mask-preserving dihedral symmetries (g(playable) === playable)
  const validSyms: number[] = [];
  for (let sym = 0; sym < 8; sym++) {
    const [tLo, tHi] = transformSingleMask(playableLo, playableHi, sym);
    if (tLo === playableLo && tHi === playableHi) {
      validSyms.push(sym);
    }
  }

  // 7. 64-bit mask hash (0,0 for standard 64-square board so existing hashes don't shift unnecessarily)
  const maskHashLo = isStandard64 ? 0 : mixHash32(playableLo, playableHi);
  const maskHashHi = isStandard64 ? 0 : mixHash32(playableHi ^ 0x9e3779b9, playableLo);

  return {
    playableLo,
    playableHi,
    playableCount,
    isStandard64,
    maskHashLo,
    maskHashHi,
    cornerLo: cornerLo >>> 0,
    cornerHi: cornerHi >>> 0,
    cornerSquares,
    cDangerLo,
    cDangerHi,
    xDangerLo,
    xDangerHi,
    parentCornerLo,
    parentCornerHi,
    edgeLo: edgeLo >>> 0,
    edgeHi: edgeHi >>> 0,
    interiorLo: interiorLo >>> 0,
    interiorHi: interiorHi >>> 0,
    wallProtectedLo,
    wallProtectedHi,
    segments,
    staticPriority,
    validSymmetries: new Uint8Array(validSyms),
  };
}

const GEOMETRY_CACHE = new Map<string, BoardGeometry>();

export function getBoardGeometry(
  playableLo: number = FULL_MASK_32,
  playableHi: number = FULL_MASK_32
): BoardGeometry {
  const uLo = playableLo >>> 0;
  const uHi = playableHi >>> 0;
  const key = `${uLo}:${uHi}`;
  const cached = GEOMETRY_CACHE.get(key);
  if (cached) return cached;

  if (GEOMETRY_CACHE.size >= 64) {
    const firstKey = GEOMETRY_CACHE.keys().next().value;
    if (firstKey !== undefined) GEOMETRY_CACHE.delete(firstKey);
  }
  const geom = computeBoardGeometry(uLo, uHi);
  GEOMETRY_CACHE.set(key, geom);
  return geom;
}

const fullAxisLo = new Uint32Array(4);
const fullAxisHi = new Uint32Array(4);
const tmpMaskA: Mask64 = { lo: 0, hi: 0 };

function shiftNeighborsAxis0(sLo: number, sHi: number, out: Mask64): void {
  // East (+1) | West (-1)
  out.lo = (((sLo & NOT_H) << 1) | ((sLo & NOT_A) >>> 1)) >>> 0;
  out.hi = (((sHi & NOT_H) << 1) | ((sHi & NOT_A) >>> 1)) >>> 0;
}

function shiftNeighborsAxis1(sLo: number, sHi: number, out: Mask64): void {
  // South (+8) | North (-8)
  const southHi = (sHi << 8) | (sLo >>> 24);
  const southLo = sLo << 8;
  const northLo = (sLo >>> 8) | (sHi << 24);
  const northHi = sHi >>> 8;
  out.lo = (southLo | northLo) >>> 0;
  out.hi = (southHi | northHi) >>> 0;
}

function shiftNeighborsAxis2(sLo: number, sHi: number, out: Mask64): void {
  // SE (+9) | NW (-9)
  const aLo = sLo & NOT_H;
  const aHi = sHi & NOT_H;
  const seHi = (aHi << 9) | (aLo >>> 23);
  const seLo = aLo << 9;

  const bLo = sLo & NOT_A;
  const bHi = sHi & NOT_A;
  const nwLo = (bLo >>> 9) | (bHi << 23);
  const nwHi = bHi >>> 9;

  out.lo = (seLo | nwLo) >>> 0;
  out.hi = (seHi | nwHi) >>> 0;
}

function shiftNeighborsAxis3(sLo: number, sHi: number, out: Mask64): void {
  // SW (+7) | NE (-7)
  const aLo = sLo & NOT_A;
  const aHi = sHi & NOT_A;
  const swHi = (aHi << 7) | (aLo >>> 25);
  const swLo = aLo << 7;

  const bLo = sLo & NOT_H;
  const bHi = sHi & NOT_H;
  const neLo = (bLo >>> 7) | (bHi << 25);
  const neHi = bHi >>> 7;

  out.lo = (swLo | neLo) >>> 0;
  out.hi = (swHi | neHi) >>> 0;
}

/**
 * Computes provably unflippable (stable) discs for color `(dLo, dHi)` on ANY arbitrary
 * board geometry `(geom)` using 4-axis wall-protection + full-segment occupancy +
 * bitwise fixed-point propagation. Zero heap allocation!
 */
export function countDynamicStableDiscs(
  dLo: number,
  dHi: number,
  occLo: number,
  occHi: number,
  geom: BoardGeometry
): number {
  if ((dLo | dHi) === 0) return 0;

  // 1. Base axis protection = wall-protected squares | 100%-occupied line segments
  fullAxisLo[0] = geom.wallProtectedLo[0];
  fullAxisHi[0] = geom.wallProtectedHi[0];
  fullAxisLo[1] = geom.wallProtectedLo[1];
  fullAxisHi[1] = geom.wallProtectedHi[1];
  fullAxisLo[2] = geom.wallProtectedLo[2];
  fullAxisHi[2] = geom.wallProtectedHi[2];
  fullAxisLo[3] = geom.wallProtectedLo[3];
  fullAxisHi[3] = geom.wallProtectedHi[3];

  const segs = geom.segments;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    if (
      ((occLo & seg.lo) >>> 0) === seg.lo &&
      ((occHi & seg.hi) >>> 0) === seg.hi
    ) {
      const a = seg.axis;
      fullAxisLo[a] = (fullAxisLo[a] | seg.lo) >>> 0;
      fullAxisHi[a] = (fullAxisHi[a] | seg.hi) >>> 0;
    }
  }

  // Initial seed: discs protected on all 4 axes simultaneously (True Corners + full-line intersections)
  let sLo =
    (dLo &
      fullAxisLo[0] &
      fullAxisLo[1] &
      fullAxisLo[2] &
      fullAxisLo[3]) >>>
    0;
  let sHi =
    (dHi &
      fullAxisHi[0] &
      fullAxisHi[1] &
      fullAxisHi[2] &
      fullAxisHi[3]) >>>
    0;

  if ((sLo | sHi) === 0) return 0;

  // Propagate stability up to 6 passes until fixed point
  for (let pass = 0; pass < 6; pass++) {
    shiftNeighborsAxis0(sLo, sHi, tmpMaskA);
    const p0Lo = fullAxisLo[0] | tmpMaskA.lo;
    const p0Hi = fullAxisHi[0] | tmpMaskA.hi;

    shiftNeighborsAxis1(sLo, sHi, tmpMaskA);
    const p1Lo = fullAxisLo[1] | tmpMaskA.lo;
    const p1Hi = fullAxisHi[1] | tmpMaskA.hi;

    shiftNeighborsAxis2(sLo, sHi, tmpMaskA);
    const p2Lo = fullAxisLo[2] | tmpMaskA.lo;
    const p2Hi = fullAxisHi[2] | tmpMaskA.hi;

    shiftNeighborsAxis3(sLo, sHi, tmpMaskA);
    const p3Lo = fullAxisLo[3] | tmpMaskA.lo;
    const p3Hi = fullAxisHi[3] | tmpMaskA.hi;

    const nextLo = (dLo & p0Lo & p1Lo & p2Lo & p3Lo) >>> 0;
    const nextHi = (dHi & p0Hi & p1Hi & p2Hi & p3Hi) >>> 0;

    if (nextLo === sLo && nextHi === sHi) break;
    sLo = nextLo;
    sHi = nextHi;
  }

  return popcount64(sLo, sHi);
}

import {
  computeLegalMovesMask,
  CORNER_HI,
  CORNER_LO,
  Mask64,
  NOT_A,
  NOT_H,
  popcount32,
  popcount64,
} from './bitboard';

// Scratch masks to avoid heap allocations inside evaluation
const evalMaskP: Mask64 = { lo: 0, hi: 0 };
const evalMaskO: Mask64 = { lo: 0, hi: 0 };

// Positional masks (Sweet 16 center & inner ring)
const CENTER4_LO = (1 << 27) | (1 << 28); // D4, E4
const CENTER4_HI = (1 << 3) | (1 << 4); // D5, E5
const SWEET16_LO = 0x003c3c00 | 0; // C3..F3, C4..F4
const SWEET16_HI = 0x00003c3c | 0; // C5..F5, C6..F6
const EDGE_MID_LO = 0x0000003c | 0; // C1..F1
const EDGE_MID_HI = 0x3c000000 | 0; // C8..F8
const EDGE_SIDE_LO = 0x81810000 | 0; // A3,H3,A4,H4
const EDGE_SIDE_HI = 0x00008181 | 0; // A5,H5,A6,H6

/**
 * Counts discs adjacent to at least one empty square (frontier discs).
 */
function countFrontier(
  dLo: number,
  dHi: number,
  eLo: number,
  eHi: number
): number {
  // Expand empty squares in all 8 directions
  const eEastLo = (eLo & NOT_H) << 1;
  const eEastHi = (eHi & NOT_H) << 1;
  const eWestLo = (eLo & NOT_A) >>> 1;
  const eWestHi = (eHi & NOT_A) >>> 1;

  // Horizontal + self for 8-neighborhood
  const hLo = eLo | eEastLo | eWestLo;
  const hHi = eHi | eEastHi | eWestHi;

  // Vertical shift of horizontal expansion gives all 8 neighbors
  const adjLo = hLo | (hLo << 8) | (hLo >>> 8) | (hHi << 24);
  const adjHi = hHi | (hHi << 8) | (hLo >>> 24) | (hHi >>> 8);

  return popcount64(dLo & adjLo, dHi & adjHi);
}

/**
 * Counts empty squares adjacent to opponent discs (potential mobility).
 */
function countPotentialMobility(
  oLo: number,
  oHi: number,
  eLo: number,
  eHi: number
): number {
  const oEastLo = (oLo & NOT_H) << 1;
  const oEastHi = (oHi & NOT_H) << 1;
  const oWestLo = (oLo & NOT_A) >>> 1;
  const oWestHi = (oHi & NOT_A) >>> 1;

  const hLo = oLo | oEastLo | oWestLo;
  const hHi = oHi | oEastHi | oWestHi;

  const adjLo = hLo | (hLo << 8) | (hLo >>> 8) | (hHi << 24);
  const adjHi = hHi | (hHi << 8) | (hLo >>> 24) | (hHi >>> 8);

  return popcount64(eLo & adjLo, eHi & adjHi);
}

/**
 * Counts corner-anchored stable discs along edges and immediate corner triangles.
 */
function countStableDiscs(dLo: number, dHi: number): number {
  let sLo = 0;
  let sHi = 0;

  // Top-left corner A1 (bit 0 of lo)
  if ((dLo & 1) !== 0) {
    sLo |= 1;
    // Top row rightwards (bits 1..6)
    let b = 1 << 1;
    for (let i = 1; i <= 6 && (dLo & b) !== 0; i++, b <<= 1) sLo |= b;
    // Left col downwards (bits 8, 16, 24 in lo; 0, 8, 16 in hi)
    let leftCont = true;
    for (let r = 1; r <= 3; r++) {
      const bit = 1 << (r * 8);
      if ((dLo & bit) !== 0) sLo |= bit;
      else {
        leftCont = false;
        break;
      }
    }
    if (leftCont) {
      for (let r = 0; r <= 2; r++) {
        const bit = 1 << (r * 8);
        if ((dHi & bit) !== 0) sHi |= bit;
        else break;
      }
    }
    // Corner triangle B2 (bit 9) if B1 (1) and A2 (8) are stable
    if ((sLo & ((1 << 1) | (1 << 8))) === ((1 << 1) | (1 << 8)) && (dLo & (1 << 9)) !== 0) {
      sLo |= 1 << 9;
    }
  }

  // Top-right corner H1 (bit 7 of lo)
  if ((dLo & (1 << 7)) !== 0) {
    sLo |= 1 << 7;
    // Top row leftwards (bits 6..1)
    for (let i = 6; i >= 1; i--) {
      const bit = 1 << i;
      if ((dLo & bit) !== 0) sLo |= bit;
      else break;
    }
    // Right col downwards (bits 15, 23, 31 in lo; 7, 15, 23 in hi)
    let rightCont = true;
    for (let r = 1; r <= 3; r++) {
      const bit = 1 << (r * 8 + 7);
      if ((dLo & bit) !== 0) sLo |= bit;
      else {
        rightCont = false;
        break;
      }
    }
    if (rightCont) {
      for (let r = 0; r <= 2; r++) {
        const bit = 1 << (r * 8 + 7);
        if ((dHi & bit) !== 0) sHi |= bit;
        else break;
      }
    }
    // Corner triangle G2 (bit 14) if G1 (6) and H2 (15) are stable
    if ((sLo & ((1 << 6) | (1 << 15))) === ((1 << 6) | (1 << 15)) && (dLo & (1 << 14)) !== 0) {
      sLo |= 1 << 14;
    }
  }

  // Bottom-left corner A8 (bit 24 of hi)
  if ((dHi & (1 << 24)) !== 0) {
    sHi |= 1 << 24;
    // Bottom row rightwards (bits 25..30 of hi)
    for (let i = 25; i <= 30; i++) {
      const bit = 1 << i;
      if ((dHi & bit) !== 0) sHi |= bit;
      else break;
    }
    // Left col upwards (bits 16, 8, 0 of hi; 24, 16, 8 of lo)
    let leftCont = true;
    for (let r = 2; r >= 0; r--) {
      const bit = 1 << (r * 8);
      if ((dHi & bit) !== 0) sHi |= bit;
      else {
        leftCont = false;
        break;
      }
    }
    if (leftCont) {
      for (let r = 3; r >= 1; r--) {
        const bit = 1 << (r * 8);
        if ((dLo & bit) !== 0) sLo |= bit;
        else break;
      }
    }
    // Corner triangle B7 (bit 17 of hi) if A7 (16) and B8 (25) are stable
    if ((sHi & ((1 << 16) | (1 << 25))) === ((1 << 16) | (1 << 25)) && (dHi & (1 << 17)) !== 0) {
      sHi |= 1 << 17;
    }
  }

  // Bottom-right corner H8 (bit 31 of hi)
  if ((dHi & (1 << 31)) !== 0) {
    sHi |= 1 << 31;
    // Bottom row leftwards (bits 30..25 of hi)
    for (let i = 30; i >= 25; i--) {
      const bit = 1 << i;
      if ((dHi & bit) !== 0) sHi |= bit;
      else break;
    }
    // Right col upwards (bits 23, 15, 7 of hi; 31, 23, 15 of lo)
    let rightCont = true;
    for (let r = 2; r >= 0; r--) {
      const bit = 1 << (r * 8 + 7);
      if ((dHi & bit) !== 0) sHi |= bit;
      else {
        rightCont = false;
        break;
      }
    }
    if (rightCont) {
      for (let r = 3; r >= 1; r--) {
        const bit = 1 << (r * 8 + 7);
        if ((dLo & bit) !== 0) sLo |= bit;
        else break;
      }
    }
    // Corner triangle G7 (bit 22 of hi) if H7 (23) and G8 (30) are stable
    if ((sHi & ((1 << 23) | (1 << 30))) === ((1 << 23) | (1 << 30)) && (dHi & (1 << 22)) !== 0) {
      sHi |= 1 << 22;
    }
  }

  return popcount64(sLo, sHi);
}

/**
 * Dynamic X-square and C-square penalty ONLY when their adjacent corner is empty.
 */
function evaluateCornerDanger(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  occLo: number,
  occHi: number
): number {
  let score = 0;

  // A1 (bit 0 of lo) empty -> X: B2 (9), C: B1 (1), A2 (8)
  if ((occLo & 1) === 0) {
    if ((pLo & (1 << 9)) !== 0) score -= 260;
    else if ((oLo & (1 << 9)) !== 0) score += 260;

    if ((pLo & (1 << 1)) !== 0) score -= 115;
    else if ((oLo & (1 << 1)) !== 0) score += 115;

    if ((pLo & (1 << 8)) !== 0) score -= 115;
    else if ((oLo & (1 << 8)) !== 0) score += 115;
  }

  // H1 (bit 7 of lo) empty -> X: G2 (14), C: G1 (6), H2 (15)
  if ((occLo & (1 << 7)) === 0) {
    if ((pLo & (1 << 14)) !== 0) score -= 260;
    else if ((oLo & (1 << 14)) !== 0) score += 260;

    if ((pLo & (1 << 6)) !== 0) score -= 115;
    else if ((oLo & (1 << 6)) !== 0) score += 115;

    if ((pLo & (1 << 15)) !== 0) score -= 115;
    else if ((oLo & (1 << 15)) !== 0) score += 115;
  }

  // A8 (bit 24 of hi) empty -> X: B7 (17), C: A7 (16), B8 (25)
  if ((occHi & (1 << 24)) === 0) {
    if ((pHi & (1 << 17)) !== 0) score -= 260;
    else if ((oHi & (1 << 17)) !== 0) score += 260;

    if ((pHi & (1 << 16)) !== 0) score -= 115;
    else if ((oHi & (1 << 16)) !== 0) score += 115;

    if ((pHi & (1 << 25)) !== 0) score -= 115;
    else if ((oHi & (1 << 25)) !== 0) score += 115;
  }

  // H8 (bit 31 of hi) empty -> X: G7 (22), C: H7 (23), G8 (30)
  if ((occHi & (1 << 31)) === 0) {
    if ((pHi & (1 << 22)) !== 0) score -= 260;
    else if ((oHi & (1 << 22)) !== 0) score += 260;

    if ((pHi & (1 << 23)) !== 0) score -= 115;
    else if ((oHi & (1 << 23)) !== 0) score += 115;

    if ((pHi & (1 << 30)) !== 0) score -= 115;
    else if ((oHi & (1 << 30)) !== 0) score += 115;
  }

  return score;
}

/**
 * Pro-level Othello heuristic evaluation (centi-disc scale: +100 = +1.0 disc advantage).
 * Relative to side-to-move (p = current player, o = opponent).
 */
export function evaluateOthello(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  emptyCount: number
): number {
  const pCount = popcount64(pLo, pHi);
  const oCount = popcount64(oLo, oHi);

  // Instant wipeout check
  if (pCount === 0) return -6400;
  if (oCount === 0) return 6400;

  // Phase interpolation: progress 0 (opening, 60 empty) -> 1 (endgame, 0 empty)
  const occLo = pLo | oLo;
  const occHi = pHi | oHi;
  const eLo = ~occLo;
  const eHi = ~occHi;

  // 1. Mobility (legal move differential)
  computeLegalMovesMask(pLo, pHi, oLo, oHi, evalMaskP);
  computeLegalMovesMask(oLo, oHi, pLo, pHi, evalMaskO);
  const pMob = popcount64(evalMaskP.lo, evalMaskP.hi);
  const oMob = popcount64(evalMaskO.lo, evalMaskO.hi);

  // Terminal position check inside heuristic
  if (pMob === 0 && oMob === 0) {
    return (pCount - oCount) * 100;
  }

  let score = 0;

  // Mobility weight: strongest in opening/midgame, tapers slightly near endgame
  const mobWeight = emptyCount > 24 ? 62 : emptyCount > 12 ? 48 : 34;
  score += (pMob - oMob) * mobWeight;

  // Pass bonus/penalty if one side has 0 moves
  if (pMob === 0) score -= 180;
  else if (oMob === 0) score += 180;

  // 2. Corner Control
  const pCorners = popcount32(pLo & CORNER_LO) + popcount32(pHi & CORNER_HI);
  const oCorners = popcount32(oLo & CORNER_LO) + popcount32(oHi & CORNER_HI);
  score += (pCorners - oCorners) * 460;

  // 3. Corner-Anchored Stable Discs
  if (pCorners > 0 || oCorners > 0) {
    const pStable = pCorners > 0 ? countStableDiscs(pLo, pHi) : 0;
    const oStable = oCorners > 0 ? countStableDiscs(oLo, oHi) : 0;
    const stableWeight = emptyCount > 20 ? 125 : 150;
    score += (pStable - oStable) * stableWeight;
  }

  // 4. Dynamic X-square & C-square danger (only while adjacent corner is empty)
  score += evaluateCornerDanger(pLo, pHi, oLo, oHi, occLo, occHi);

  // 5. Potential Mobility & Frontier Discs (crucial in opening/midgame)
  if (emptyCount > 10) {
    const pPotMob = countPotentialMobility(oLo, oHi, eLo, eHi);
    const oPotMob = countPotentialMobility(pLo, pHi, eLo, eHi);
    score += (pPotMob - oPotMob) * 15;

    const pFrontier = countFrontier(pLo, pHi, eLo, eHi);
    const oFrontier = countFrontier(oLo, oHi, eLo, eHi);
    const frontierWeight = emptyCount > 30 ? 22 : 16;
    score -= (pFrontier - oFrontier) * frontierWeight;
  }

  // 6. Parity (odd empty squares favors side to move getting last move)
  if (emptyCount <= 28) {
    const parityBonus = emptyCount <= 16 ? 55 : 32;
    score += (emptyCount & 1) === 1 ? parityBonus : -parityBonus;
  }

  // 7. Positional structure (Sweet 16 + center edges)
  const pSweet = popcount64(pLo & SWEET16_LO, pHi & SWEET16_HI);
  const oSweet = popcount64(oLo & SWEET16_LO, oHi & SWEET16_HI);
  const pCenter = popcount64(pLo & CENTER4_LO, pHi & CENTER4_HI);
  const oCenter = popcount64(oLo & CENTER4_LO, oHi & CENTER4_HI);
  const pEdges =
    popcount64(pLo & EDGE_MID_LO, pHi & EDGE_MID_HI) +
    popcount64(pLo & EDGE_SIDE_LO, pHi & EDGE_SIDE_HI);
  const oEdges =
    popcount64(oLo & EDGE_MID_LO, oHi & EDGE_MID_HI) +
    popcount64(oLo & EDGE_SIDE_LO, oHi & EDGE_SIDE_HI);

  if (emptyCount > 20) {
    score += (pSweet - oSweet) * 12;
    score += (pCenter - oCenter) * 8;
    score += (pEdges - oEdges) * 24;
  } else {
    score += (pEdges - oEdges) * 30;
  }

  // 8. Disc count weight (negative/minimal in opening to avoid over-flipping, positive in late midgame)
  const discDiff = pCount - oCount;
  if (emptyCount > 40) {
    score -= discDiff * 6;
  } else if (emptyCount <= 18) {
    score += discDiff * (22 - emptyCount) * 4;
  }

  // Clamp to safe midgame range [-6200, +6200]
  if (score > 6200) return 6200;
  if (score < -6200) return -6200;
  return score | 0;
}

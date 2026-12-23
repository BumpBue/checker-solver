import {
  computeLegalMovesMask,
  Mask64,
  NOT_A,
  NOT_H,
  popcount64,
} from './bitboard';
import {
  BoardGeometry,
  countDynamicStableDiscs,
  getBoardGeometry,
} from './geometry';

// Scratch masks to avoid heap allocations inside evaluation
const evalMaskP: Mask64 = { lo: 0, hi: 0 };
const evalMaskO: Mask64 = { lo: 0, hi: 0 };

/**
 * Counts discs adjacent to at least one playable empty square (frontier discs).
 * Void squares are excluded from `eLo/eHi`, so Void walls never penalize discs!
 */
function countFrontier(
  dLo: number,
  dHi: number,
  eLo: number,
  eHi: number
): number {
  const eEastLo = (eLo & NOT_H) << 1;
  const eEastHi = (eHi & NOT_H) << 1;
  const eWestLo = (eLo & NOT_A) >>> 1;
  const eWestHi = (eHi & NOT_A) >>> 1;

  const hLo = eLo | eEastLo | eWestLo;
  const hHi = eHi | eEastHi | eWestHi;

  const adjLo = hLo | (hLo << 8) | (hLo >>> 8) | (hHi << 24);
  const adjHi = hHi | (hHi << 8) | (hLo >>> 24) | (hHi >>> 8);

  return popcount64(dLo & adjLo, dHi & adjHi);
}

/**
 * Counts playable empty squares adjacent to opponent discs (potential mobility).
 * Because `eLo/eHi` is already masked to `playable`, Void squares are never counted.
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
 * Dynamic X-square and C-square penalty ONLY while their parent True Corner is empty.
 * Generalizes automatically across Standard (4 corners), Cross/Octagon (8 corners),
 * Mini 6x6 (4 corners), Donut, and arbitrary Custom shapes.
 */
function evaluateDynamicCornerDanger(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  occLo: number,
  occHi: number,
  geom: BoardGeometry
): number {
  let score = 0;
  const corners = geom.cornerSquares;
  const xLoArr = geom.xDangerLo;
  const xHiArr = geom.xDangerHi;
  const cLoArr = geom.cDangerLo;
  const cHiArr = geom.cDangerHi;

  for (let i = 0; i < corners.length; i++) {
    const cSq = corners[i];
    const cornerEmpty =
      cSq < 32
        ? (occLo & (1 << cSq)) === 0
        : (occHi & (1 << (cSq - 32))) === 0;

    if (cornerEmpty) {
      const xLo = xLoArr[i];
      const xHi = xHiArr[i];
      if ((xLo | xHi) !== 0) {
        const pX = popcount64(pLo & xLo, pHi & xHi);
        const oX = popcount64(oLo & xLo, oHi & xHi);
        score += (oX - pX) * 260;
      }

      const cLo = cLoArr[i];
      const cHi = cHiArr[i];
      if ((cLo | cHi) !== 0) {
        const pC = popcount64(pLo & cLo, pHi & cHi);
        const oC = popcount64(oLo & cLo, oHi & cHi);
        score += (oC - pC) * 115;
      }
    }
  }

  return score;
}

/**
 * Pro-level mask-aware Othello heuristic evaluation (centi-disc scale: +100 = +1.0 disc advantage).
 * Relative to side-to-move (p = current player, o = opponent).
 */
export function evaluateOthello(
  pLo: number,
  pHi: number,
  oLo: number,
  oHi: number,
  emptyCount: number,
  geom: BoardGeometry = getBoardGeometry()
): number {
  const pCount = popcount64(pLo, pHi);
  const oCount = popcount64(oLo, oHi);

  // Instant wipeout check
  if (pCount === 0) return -6400;
  if (oCount === 0) return 6400;

  const occLo = (pLo | oLo) >>> 0;
  const occHi = (pHi | oHi) >>> 0;
  const eLo = (~occLo & geom.playableLo) >>> 0;
  const eHi = (~occHi & geom.playableHi) >>> 0;

  // Normalize phase progression relative to board's total playable capacity
  const scaledEmpty = geom.isStandard64
    ? emptyCount
    : Math.round(
        (emptyCount * 60) / Math.max(4, geom.playableCount - 4)
      );

  // 1. Mobility (legal move differential restricted to playable mask)
  computeLegalMovesMask(
    pLo,
    pHi,
    oLo,
    oHi,
    evalMaskP,
    geom.playableLo,
    geom.playableHi
  );
  computeLegalMovesMask(
    oLo,
    oHi,
    pLo,
    pHi,
    evalMaskO,
    geom.playableLo,
    geom.playableHi
  );
  const pMob = popcount64(evalMaskP.lo, evalMaskP.hi);
  const oMob = popcount64(evalMaskO.lo, evalMaskO.hi);

  // Terminal position check inside heuristic
  if (pMob === 0 && oMob === 0) {
    return (pCount - oCount) * 100;
  }

  let score = 0;

  const mobWeight = scaledEmpty > 24 ? 62 : scaledEmpty > 12 ? 48 : 34;
  score += (pMob - oMob) * mobWeight;

  if (pMob === 0) score -= 180;
  else if (oMob === 0) score += 180;

  // 2. Dynamic True Corner Control
  const pCorners = popcount64(pLo & geom.cornerLo, pHi & geom.cornerHi);
  const oCorners = popcount64(oLo & geom.cornerLo, oHi & geom.cornerHi);
  score += (pCorners - oCorners) * 460;

  // 3. Provably Unflippable Stable Discs (4-axis bitwise propagation across arbitrary geometry)
  const pStable = countDynamicStableDiscs(pLo, pHi, occLo, occHi, geom);
  const oStable = countDynamicStableDiscs(oLo, oHi, occLo, occHi, geom);
  if (pStable !== oStable) {
    const stableWeight = scaledEmpty > 20 ? 125 : 150;
    score += (pStable - oStable) * stableWeight;
  }

  // 4. Dynamic X-square & C-square danger (strictly while parent True Corner is empty)
  score += evaluateDynamicCornerDanger(
    pLo,
    pHi,
    oLo,
    oHi,
    occLo,
    occHi,
    geom
  );

  // 5. Mask-aware Potential Mobility & Frontier Discs
  if (scaledEmpty > 10) {
    const pPotMob = countPotentialMobility(oLo, oHi, eLo, eHi);
    const oPotMob = countPotentialMobility(pLo, pHi, eLo, eHi);
    score += (pPotMob - oPotMob) * 15;

    const pFrontier = countFrontier(pLo, pHi, eLo, eHi);
    const oFrontier = countFrontier(oLo, oHi, eLo, eHi);
    const frontierWeight = scaledEmpty > 30 ? 22 : 16;
    score -= (pFrontier - oFrontier) * frontierWeight;
  }

  // 6. Parity (odd playable empty count favors side to move getting last move)
  if (scaledEmpty <= 28) {
    const parityBonus = scaledEmpty <= 16 ? 55 : 32;
    score += (emptyCount & 1) === 1 ? parityBonus : -parityBonus;
  }

  // 7. Dynamic Wall-Adjacent Safe Edges & Sweet Interior Control
  const pEdges = popcount64(pLo & geom.edgeLo, pHi & geom.edgeHi);
  const oEdges = popcount64(oLo & geom.edgeLo, oHi & geom.edgeHi);
  const pInterior = popcount64(pLo & geom.interiorLo, pHi & geom.interiorHi);
  const oInterior = popcount64(oLo & geom.interiorLo, oHi & geom.interiorHi);

  if (scaledEmpty > 20) {
    score += (pInterior - oInterior) * 12;
    score += (pEdges - oEdges) * 24;
  } else {
    score += (pEdges - oEdges) * 30;
  }

  // 8. Disc count weight (minimal/negative early, growing in late midgame)
  const discDiff = pCount - oCount;
  if (scaledEmpty > 40) {
    score -= discDiff * 6;
  } else if (scaledEmpty <= 18) {
    score += discDiff * (22 - scaledEmpty) * 4;
  }

  if (score > 6200) return 6200;
  if (score < -6200) return -6200;
  return score | 0;
}

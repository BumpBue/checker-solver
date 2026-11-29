import { Color, colorToSign, RuleConfig } from './types';

export function getKingValue(rule: RuleConfig): number {
  if (!rule.flyingKing) return 180;
  if (rule.kingMustLandDirectlyBehind) return 300;
  return 340;
}

const MAN_VALUE = 100;

export function evaluateBoard(
  board: Int8Array,
  turn: Color,
  rule: RuleConfig
): number {
  const size = rule.boardSize;
  const kingVal = getKingValue(rule);
  const centerCoord = (size - 1) / 2;

  let redMaterial = 0;
  let blackMaterial = 0;
  let redMen = 0;
  let blackMen = 0;

  let redPos = 0;
  let blackPos = 0;

  const redKingSquares: number[] = [];
  const blackKingSquares: number[] = [];
  const redPieceSquares: number[] = [];
  const blackPieceSquares: number[] = [];

  for (let sq = 0; sq < size * size; sq++) {
    const p = board[sq];
    if (p === 0) continue;

    const r = Math.floor(sq / size);
    const c = sq % size;
    const distFromCenter = Math.abs(r - centerCoord) + Math.abs(c - centerCoord);
    const centerBonus = Math.max(0, Math.round((size - distFromCenter) * 3));

    if (p === 1) {
      // Red Man (moves up toward row 0)
      redMaterial += MAN_VALUE;
      redMen++;
      redPieceSquares.push(sq);

      const adv = size - 1 - r;
      redPos += adv * 6 + centerBonus;
      if (r === size - 1) redPos += 14; // Back row guardian
    } else if (p === 2) {
      // Red King
      redMaterial += kingVal;
      redKingSquares.push(sq);
      redPieceSquares.push(sq);

      redPos += centerBonus * 2;
      if (!rule.orthogonal && r + c === size - 1) {
        redPos += 16; // Main long diagonal control
      }
    } else if (p === -1) {
      // Black Man (moves down toward row size - 1)
      blackMaterial += MAN_VALUE;
      blackMen++;
      blackPieceSquares.push(sq);

      const adv = r;
      blackPos += adv * 6 + centerBonus;
      if (r === 0) blackPos += 14; // Back row guardian
    } else if (p === -2) {
      // Black King
      blackMaterial += kingVal;
      blackKingSquares.push(sq);
      blackPieceSquares.push(sq);

      blackPos += centerBonus * 2;
      if (!rule.orthogonal && r + c === size - 1) {
        blackPos += 16; // Main long diagonal control
      }
    }
  }

  // Discount back-row bonus if opponent has no unpromoted men left
  if (blackMen === 0) {
    for (let c = 0; c < size; c++) {
      if (board[(size - 1) * size + c] === 1) redPos -= 14;
    }
  }
  if (redMen === 0) {
    for (let c = 0; c < size; c++) {
      if (board[c] === -1) blackPos -= 14;
    }
  }

  let score = redMaterial - blackMaterial + (redPos - blackPos);

  // Formation cohesion & hanging piece detection
  const cohesionWeight = rule.forcedCapture ? 5 : 12;
  const hangingManPenalty = rule.forcedCapture ? 10 : 48;
  const hangingKingPenalty = rule.forcedCapture ? 16 : 90;

  if (rule.orthogonal) {
    for (let i = 0; i < redPieceSquares.length; i++) {
      const sq = redPieceSquares[i];
      const r = Math.floor(sq / size);
      const c = sq % size;
      // Backed up from behind (r+1, c) or sideways
      if (r + 1 < size && board[(r + 1) * size + c] > 0) score += cohesionWeight;
      // Check immediate vertical/horizontal capture threat
      if (
        r - 1 >= 0 &&
        r + 1 < size &&
        board[(r - 1) * size + c] < 0 &&
        board[(r + 1) * size + c] === 0
      ) {
        score -= board[sq] === 2 ? hangingKingPenalty : hangingManPenalty;
      }
      if (
        c - 1 >= 0 &&
        c + 1 < size &&
        ((board[r * size + (c - 1)] < 0 && board[r * size + (c + 1)] === 0) ||
          (board[r * size + (c + 1)] < 0 && board[r * size + (c - 1)] === 0))
      ) {
        score -= board[sq] === 2 ? hangingKingPenalty : hangingManPenalty;
      }
    }
    for (let i = 0; i < blackPieceSquares.length; i++) {
      const sq = blackPieceSquares[i];
      const r = Math.floor(sq / size);
      const c = sq % size;
      if (r - 1 >= 0 && board[(r - 1) * size + c] < 0) score -= cohesionWeight;
      if (
        r - 1 >= 0 &&
        r + 1 < size &&
        board[(r + 1) * size + c] > 0 &&
        board[(r - 1) * size + c] === 0
      ) {
        score += board[sq] === -2 ? hangingKingPenalty : hangingManPenalty;
      }
      if (
        c - 1 >= 0 &&
        c + 1 < size &&
        ((board[r * size + (c - 1)] > 0 && board[r * size + (c + 1)] === 0) ||
          (board[r * size + (c + 1)] > 0 && board[r * size + (c - 1)] === 0))
      ) {
        score += board[sq] === -2 ? hangingKingPenalty : hangingManPenalty;
      }
    }
  } else {
    // Diagonal cohesion & hanging check
    for (let i = 0; i < redPieceSquares.length; i++) {
      const sq = redPieceSquares[i];
      const r = Math.floor(sq / size);
      const c = sq % size;

      // Support from behind (r+1, c-1) or (r+1, c+1)
      let supported = 0;
      if (r + 1 < size) {
        if (c - 1 >= 0 && board[(r + 1) * size + (c - 1)] > 0) supported++;
        if (c + 1 < size && board[(r + 1) * size + (c + 1)] > 0) supported++;
      }
      score += supported * cohesionWeight;

      // Check if threatened by an adjacent enemy piece with empty landing square opposite
      let threatened = false;
      if (r - 1 >= 0 && r + 1 < size && c - 1 >= 0 && c + 1 < size) {
        const nw = board[(r - 1) * size + (c - 1)];
        const se = board[(r + 1) * size + (c + 1)];
        const ne = board[(r - 1) * size + (c + 1)];
        const sw = board[(r + 1) * size + (c - 1)];

        if (
          (nw < 0 && se === 0) ||
          (ne < 0 && sw === 0) ||
          (se === -2 && nw === 0) ||
          (sw === -2 && ne === 0) ||
          (rule.menCaptureBackward && ((se < 0 && nw === 0) || (sw < 0 && ne === 0)))
        ) {
          threatened = true;
        }
      }
      if (threatened) {
        score -= board[sq] === 2 ? hangingKingPenalty : hangingManPenalty;
      }
    }

    for (let i = 0; i < blackPieceSquares.length; i++) {
      const sq = blackPieceSquares[i];
      const r = Math.floor(sq / size);
      const c = sq % size;

      let supported = 0;
      if (r - 1 >= 0) {
        if (c - 1 >= 0 && board[(r - 1) * size + (c - 1)] < 0) supported++;
        if (c + 1 < size && board[(r - 1) * size + (c + 1)] < 0) supported++;
      }
      score -= supported * cohesionWeight;

      let threatened = false;
      if (r - 1 >= 0 && r + 1 < size && c - 1 >= 0 && c + 1 < size) {
        const nw = board[(r - 1) * size + (c - 1)];
        const se = board[(r + 1) * size + (c + 1)];
        const ne = board[(r - 1) * size + (c + 1)];
        const sw = board[(r + 1) * size + (c - 1)];

        if (
          (se > 0 && nw === 0) ||
          (sw > 0 && ne === 0) ||
          (nw === 2 && se === 0) ||
          (ne === 2 && sw === 0) ||
          (rule.menCaptureBackward && ((nw > 0 && se === 0) || (ne > 0 && sw === 0)))
        ) {
          threatened = true;
        }
      }
      if (threatened) {
        score += board[sq] === -2 ? hangingKingPenalty : hangingManPenalty;
      }
    }
  }

  // Endgame Mop-Up Evaluation (Guaranteed Win Conversion)
  const totalPieces = redPieceSquares.length + blackPieceSquares.length;
  const matDiff = redMaterial - blackMaterial;

  if (totalPieces <= 8 && Math.abs(matDiff) >= 120) {
    const redWinning = matDiff > 0;
    const attackers = redWinning ? redKingSquares : blackKingSquares;
    const defenders = redWinning ? blackPieceSquares : redPieceSquares;
    const mopSign = redWinning ? 1 : -1;

    let mopUpBonus = 0;

    // 1. Push defenders toward edges/corners
    for (let i = 0; i < defenders.length; i++) {
      const dSq = defenders[i];
      const dr = Math.floor(dSq / size);
      const dc = dSq % size;
      const edgeDist = Math.abs(dr - centerCoord) + Math.abs(dc - centerCoord);
      mopUpBonus += Math.round(edgeDist * 10);

      // For non-flying kings, penalize letting lone defender hide in double-corner
      if (!rule.flyingKing && defenders.length === 1) {
        const inDoubleCorner =
          (dr <= 1 && dc >= size - 2) || (dr >= size - 2 && dc <= 1);
        if (inDoubleCorner) {
          mopUpBonus -= 18;
        }
      }
    }

    // 2. Minimize distance between attacking kings and defending pieces
    if (attackers.length > 0 && defenders.length > 0) {
      let totalMinDist = 0;
      for (let j = 0; j < defenders.length; j++) {
        const dSq = defenders[j];
        const dr = Math.floor(dSq / size);
        const dc = dSq % size;
        let minDist = 999;
        for (let i = 0; i < attackers.length; i++) {
          const aSq = attackers[i];
          const ar = Math.floor(aSq / size);
          const ac = aSq % size;
          const dist = Math.max(Math.abs(ar - dr), Math.abs(ac - dc));
          if (dist < minDist) minDist = dist;
        }
        totalMinDist += minDist;
      }
      mopUpBonus += (size * defenders.length - totalMinDist) * 14;
    }

    score += mopSign * mopUpBonus;
  }

  // Slight tempo bonus for side to move
  const sign = colorToSign(turn);
  return score * sign + 6;
}

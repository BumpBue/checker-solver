export type Locale = 'th' | 'en';

export interface Dictionary {
  appTitle: string;
  appSubtitle: string;
  gameCheckers: string;
  gameOthello: string;
  gameOthelloShort: string;
  othelloBlackFirst: string;
  othelloWhite: string;
  othelloBlackShort: string;
  othelloWhiteShort: string;
  othelloBlackTurn: string;
  othelloWhiteTurn: string;
  othelloBlackDisc: string;
  othelloWhiteDisc: string;
  othelloEmptyLabel: string;
  othelloExactBadge: string;
  othelloBookBadge: string;
  othelloShowScores: string;
  othelloHideScores: string;
  othelloFast: string;
  othelloBalanced: string;
  othelloDeepest: string;
  othelloOpponentTurnTitle: string;
  othelloOpponentTurnDesc: string;
  othelloAutoPassTitle: string;
  othelloAutoPassDescBlack: string;
  othelloAutoPassDescWhite: string;
  othelloGameOverTitle: string;
  othelloBlackWins: string;
  othelloWhiteWins: string;
  othelloDraw: string;
  othelloExactWin: string;
  othelloExactLoss: string;
  othelloExactDraw: string;
  othelloBlackAdvantage: string;
  othelloWhiteAdvantage: string;
  othelloSetupDesc: string;
  othelloShapeLabel: string;
  othelloShapeStandard: string;
  othelloShapeCross: string;
  othelloShapeOctagon: string;
  othelloShapeMini6: string;
  othelloShapeDonut: string;
  othelloShapeCustom: string;
  othelloVoidTool: string;
  othelloStartSwapTooltip: string;
  othelloStartWB: string;
  othelloStartBW: string;
  othelloStartWBShort: string;
  othelloStartBWShort: string;
  forcedCaptureOn: string;
  forcedCaptureOff: string;
  forcedShortOn: string;
  forcedShortOff: string;
  forcedCaptureDescOn: string;
  forcedCaptureDescOff: string;
  mySideLabel: string;
  mySideRed: string;
  mySideBlack: string;
  calculateBestMove: string;
  stopSearch: string;
  calculating: string;
  bestMove: string;
  expectedReply: string;
  noLegalMoves: string;
  gameOverNoMovesDesc: string;
  captureCount: string;
  promotesBadge: string;
  eval: string;
  depth: string;
  speed: string;
  time: string;
  nodes: string;
  topCandidates: string;
  pvLine: string;
  pvPreviewBanner: string;
  exitPreview: string;
  multiJumpBanner: string;
  multiJumpOptionalStopHint: string;
  finishJumpHere: string;
  cancelChain: string;
  turnToMove: string;
  redTurn: string;
  blackTurn: string;
  rulesetAndRules: string;
  customRules: string;
  startingRowsLabel: string;
  firstMoveLabel: string;
  searchControl: string;
  fast: string;
  deep: string;
  ultra: string;
  fixedDepth: string;
  moveHistory: string;
  noMovesYet: string;
  startPosition: string;
  setupMode: string;
  exitSetupMode: string;
  setupModeBannerTitle: string;
  setupModeBannerDesc: string;
  selectMoveTool: string;
  redMan: string;
  redKing: string;
  blackMan: string;
  blackKing: string;
  eraser: string;
  autoSolve: string;
  applyBestMove: string;
  undo: string;
  redo: string;
  resetBoard: string;
  resetToRuleDefault: string;
  clearBoard: string;
  flipBoard: string;
  copyShareLink: string;
  linkCopied: string;
  coordsToggle: string;
  coordsAlgebraic: string;
  coordsPdn: string;
  coordsOff: string;
  themeLabel: string;
  workerMode: string;
  apiMode: string;
  apiFallbackNotice: string;
  yourTurnThinkingTitle: string;
  yourTurnReadyTitle: string;
  yourTurnReadyDesc: string;
  yourTurnIdleDesc: string;
  opponentTurnManualTitle: string;
  opponentTurnManualDesc: string;
  analyzeOpponentAnyway: string;
  peekingOpponentTitle: string;
  winIn: string;
  lossIn: string;
  even: string;
  redAdvantage: string;
  blackAdvantage: string;
  customRulesTitle: string;
  close: string;
  applyRules: string;
  errorBoundaryTitle: string;
  errorBoundaryDesc: string;
  errorBoundaryReset: string;
  ruleFlags: {
    boardSize: string;
    orthogonal: string;
    forcedCapture: string;
    maxCapture: string;
    maxCaptureKingPriority: string;
    flyingKing: string;
    kingFlyingFirstCapture: string;
    kingFlyingChainCapture: string;
    kingMustLandDirectlyBehind: string;
    menCaptureBackward: string;
    menMoveSideways: string;
    menCanCaptureKings: string;
    midJumpPromotion: string;
    removeCapturedDuringJump: string;
  };
}

export const DICTIONARIES: Record<Locale, Dictionary> = {
  th: {
    appTitle: 'Board Master Solver',
    appSubtitle: 'สตูดิโอวิเคราะห์กลยุทธ์หมากกระดานและคำนวณตาเดินแนะนำ',
    gameCheckers: 'หมากฮอส',
    gameOthello: 'หมากหนีบ (Othello)',
    gameOthelloShort: 'หมากหนีบ',
    othelloBlackFirst: 'ดำ (เริ่มก่อน)',
    othelloWhite: 'ขาว',
    othelloBlackShort: 'ดำ',
    othelloWhiteShort: 'ขาว',
    othelloBlackTurn: 'ตาดำ',
    othelloWhiteTurn: 'ตาขาว',
    othelloBlackDisc: 'หมากดำ',
    othelloWhiteDisc: 'หมากขาว',
    othelloEmptyLabel: 'ว่าง',
    othelloExactBadge: 'EXACT',
    othelloBookBadge: 'BOOK',
    othelloShowScores: 'คะแนนทุกช่อง',
    othelloHideScores: 'ซ่อนคะแนน',
    othelloFast: 'เร็ว',
    othelloBalanced: 'สมดุล',
    othelloDeepest: 'ลึกสุด',
    othelloOpponentTurnTitle: 'ตาคู่แข่ง — วางหมากคู่แข่งบนกระดาน',
    othelloOpponentTurnDesc: 'คลิกช่องที่คู่แข่งลงจริง ระบบจะคำนวณตาโต้กลับให้ทันที',
    othelloAutoPassTitle: 'ข้ามตาอัตโนมัติ (PASS)',
    othelloAutoPassDescBlack: 'ฝั่งดำไม่มีตาเดิน ระบบข้ามตาให้ฝั่งขาวเดินต่อทันที',
    othelloAutoPassDescWhite: 'ฝั่งขาวไม่มีตาเดิน ระบบข้ามตาให้ฝั่งดำเดินต่อทันที',
    othelloGameOverTitle: 'จบเกม',
    othelloBlackWins: 'ฝั่งดำชนะ',
    othelloWhiteWins: 'ฝั่งขาวชนะ',
    othelloDraw: 'เสมอ',
    othelloExactWin: 'ชนะ',
    othelloExactLoss: 'แพ้',
    othelloExactDraw: 'เสมอ',
    othelloBlackAdvantage: 'ดำได้เปรียบ',
    othelloWhiteAdvantage: 'ขาวได้เปรียบ',
    othelloSetupDesc: 'คลิกหรือลากเพื่อวางหมาก ลบหมาก หรือปิดช่อง (Void) แล้วเลือกฝ่ายที่จะเริ่มเดิน',
    othelloShapeLabel: 'ทรงกระดาน',
    othelloShapeStandard: 'มาตรฐาน 8x8',
    othelloShapeCross: 'กากบาท 48',
    othelloShapeOctagon: 'แปดเหลี่ยม 52',
    othelloShapeMini6: 'มินิ 6x6',
    othelloShapeDonut: 'มีรูตรงกลาง',
    othelloShapeCustom: 'กำหนดเอง',
    othelloVoidTool: 'ปิดช่อง',
    othelloStartSwapTooltip: 'สลับหมากตั้งต้น (ขาว-ดำ / ดำ-ขาว)',
    othelloStartWB: 'เริ่ม: ขาว-ดำ',
    othelloStartBW: 'เริ่ม: ดำ-ขาว',
    othelloStartWBShort: 'ขาว-ดำ',
    othelloStartBWShort: 'ดำ-ขาว',
    forcedCaptureOn: 'บังคับกิน: เปิด',
    forcedCaptureOff: 'ไม่บังคับกิน',
    forcedShortOn: 'บังคับกิน',
    forcedShortOff: 'ไม่บังคับกิน',
    forcedCaptureDescOn: 'เมื่อมีจังหวะกิน ต้องเดินตากินเท่านั้น',
    forcedCaptureDescOff: 'ไม่บังคับกิน เลือกเดินปกติหรือหยุดระหว่างกินหลายต่อได้',
    mySideLabel: 'ฝั่งของเรา',
    mySideRed: 'แดง',
    mySideBlack: 'ดำ',
    calculateBestMove: 'วิเคราะห์',
    stopSearch: 'หยุด',
    calculating: 'กำลังคิด...',
    bestMove: 'ตาเดินแนะนำ',
    expectedReply: 'คู่แข่งอาจเดิน',
    noLegalMoves: 'ไม่มีตาเดิน',
    gameOverNoMovesDesc: 'ฝ่ายที่ต้องเดินหมดหมากหรือถูกปิดตาเดินทั้งหมด',
    captureCount: 'กิน',
    promotesBadge: 'เข้าฮอส',
    eval: 'คะแนน',
    depth: 'ความลึก',
    speed: 'ความเร็ว',
    time: 'เวลา',
    nodes: 'โหนด',
    topCandidates: 'ตาเดินทางเลือก',
    pvLine: 'เส้นทางคาดการณ์ (PV)',
    pvPreviewBanner: 'กำลังดูเส้นทางคาดการณ์ — กลับกระดานจริงก่อนเดินหมาก',
    exitPreview: 'กลับกระดานจริง',
    multiJumpBanner: 'กินหลายต่อ — เลือกช่องลงถัดไป',
    multiJumpOptionalStopHint: 'ไม่บังคับกิน: กินต่อหรือกดจบตานี้ได้ทันที',
    finishJumpHere: 'หยุดกินตรงนี้',
    cancelChain: 'ยกเลิก',
    turnToMove: 'ฝ่ายเดิน',
    redTurn: 'ตาแดง',
    blackTurn: 'ตาดำ',
    rulesetAndRules: 'กติกาหมากฮอส',
    customRules: 'กติกาเอง',
    startingRowsLabel: 'จำนวนแถวเริ่มต้นต่อฝั่ง',
    firstMoveLabel: 'ฝ่ายเริ่มเดินก่อน',
    searchControl: 'ระดับการคำนวณ',
    fast: 'เร็ว',
    deep: 'มาตรฐาน',
    ultra: 'ลึกพิเศษ',
    fixedDepth: 'กำหนดลึก',
    moveHistory: 'ประวัติตาเดิน',
    noMovesYet: 'ยังไม่มีประวัติตาเดิน',
    startPosition: 'ตำแหน่งเริ่มต้น',
    setupMode: 'จัดหมาก',
    exitSetupMode: 'เสร็จสิ้น',
    setupModeBannerTitle: 'โหมดจัดกระดาน',
    setupModeBannerDesc: 'คลิกหรือลากเพื่อวาง/ลบหมาก และเลือกฝ่ายที่จะเริ่มเดิน',
    selectMoveTool: 'เดินหมาก',
    redMan: 'เบี้ยแดง',
    redKing: 'ฮอสแดง',
    blackMan: 'เบี้ยดำ',
    blackKing: 'ฮอสดำ',
    eraser: 'ลบหมาก',
    autoSolve: 'อัตโนมัติ',
    applyBestMove: 'ใช้ตาเดินนี้',
    undo: 'ย้อน',
    redo: 'ทำซ้ำ',
    resetBoard: 'เริ่มใหม่',
    resetToRuleDefault: 'รีเซ็ต',
    clearBoard: 'ล้างกระดาน',
    flipBoard: 'พลิก',
    copyShareLink: 'แชร์',
    linkCopied: 'คัดลอกแล้ว',
    coordsToggle: 'พิกัดช่อง',
    coordsAlgebraic: 'A1',
    coordsPdn: 'PDN',
    coordsOff: 'ปิด',
    themeLabel: 'ธีมกระดาน',
    workerMode: 'Worker',
    apiMode: 'API',
    apiFallbackNotice: 'สลับใช้ Server API อัตโนมัติ',
    yourTurnThinkingTitle: 'ตาของเรา — กำลังคำนวณ...',
    yourTurnReadyTitle: 'ตาของเรา — ตาเดินแนะนำพร้อมแล้ว',
    yourTurnReadyDesc: 'กด "ใช้ตาเดินนี้" (Space) หรือขยับหมากบนกระดาน',
    yourTurnIdleDesc: 'กดวิเคราะห์เพื่อคำนวณตาเดินแนะนำ',
    opponentTurnManualTitle: 'ตาคู่แข่ง — ขยับหมากคู่แข่งบนกระดาน',
    opponentTurnManualDesc: 'ขยับหมากคู่แข่งตามจริง ระบบจะคำนวณตาโต้กลับให้ทันที',
    analyzeOpponentAnyway: 'ส่องตาคู่แข่ง',
    peekingOpponentTitle: 'กำลังวิเคราะห์ตาของฝ่ายคู่แข่ง',
    winIn: 'ชนะใน',
    lossIn: 'แพ้ใน',
    even: 'สูสี',
    redAdvantage: 'แดงได้เปรียบ',
    blackAdvantage: 'ดำได้เปรียบ',
    customRulesTitle: 'ตั้งค่ากติกาแบบละเอียด',
    close: 'ปิด',
    applyRules: 'บันทึกกติกา',
    errorBoundaryTitle: 'เกิดข้อผิดพลาดในหน้าวิเคราะห์',
    errorBoundaryDesc: 'ระบบพบข้อผิดพลาดที่ไม่คาดคิด กดรีเซ็ตเพื่อกลับมาใช้งานต่อได้ทันที',
    errorBoundaryReset: 'รีเซ็ตหน้าวิเคราะห์',
    ruleFlags: {
      boardSize: 'ขนาดกระดาน (8x8 / 10x10)',
      orthogonal: 'เดินแนวตั้ง-แนวนอน (ตุรกี)',
      forcedCapture: 'บังคับกิน (Forced Capture)',
      maxCapture: 'ต้องกินจำนวนมากที่สุด (Max Capture)',
      maxCaptureKingPriority: 'กินฮอสก่อนเมื่อจำนวนเท่ากัน (อิตาลี)',
      flyingKing: 'ฮอสเดินและกินระยะไกลได้ (Flying King)',
      kingFlyingFirstCapture: 'ฮอสบินข้ามช่องตอนกินจังหวะแรก',
      kingFlyingChainCapture: 'ฮอสบินข้ามช่องตอนกินต่อเนื่อง',
      kingMustLandDirectlyBehind: 'ฮอสต้องลงช่องถัดหลังตัวที่กินทันที (ไทย)',
      menCaptureBackward: 'เบี้ยธรรมดากินถอยหลังได้',
      menMoveSideways: 'เบี้ยธรรมดาเดิน/กินด้านข้างได้',
      menCanCaptureKings: 'เบี้ยธรรมดากินฮอสได้',
      midJumpPromotion: 'เข้าฮอสกลางทางแล้วกินต่อเป็นฮอสทันที (รัสเซีย)',
      removeCapturedDuringJump: 'หยิบหมากที่ถูกกินออกทันทีระหว่างกินหลายต่อ',
    },
  },
  en: {
    appTitle: 'Board Master Solver',
    appSubtitle: 'Tactical Board Game Analysis Studio & Best Move Engine',
    gameCheckers: 'Checkers',
    gameOthello: 'Othello',
    gameOthelloShort: 'Othello',
    othelloBlackFirst: 'Black (First)',
    othelloWhite: 'White',
    othelloBlackShort: 'Black',
    othelloWhiteShort: 'White',
    othelloBlackTurn: 'Black Turn',
    othelloWhiteTurn: 'White Turn',
    othelloBlackDisc: 'Black Disc',
    othelloWhiteDisc: 'White Disc',
    othelloEmptyLabel: 'Empty',
    othelloExactBadge: 'EXACT',
    othelloBookBadge: 'BOOK',
    othelloShowScores: 'All Scores',
    othelloHideScores: 'Hide Scores',
    othelloFast: 'Fast',
    othelloBalanced: 'Balanced',
    othelloDeepest: 'Deepest',
    othelloOpponentTurnTitle: "Opponent's Turn — Place opponent disc on board",
    othelloOpponentTurnDesc: "Click the square where your opponent played to trigger your best reply.",
    othelloAutoPassTitle: 'Automatic PASS',
    othelloAutoPassDescBlack: 'Black has no legal moves — turn passed to White.',
    othelloAutoPassDescWhite: 'White has no legal moves — turn passed to Black.',
    othelloGameOverTitle: 'Game Over',
    othelloBlackWins: 'Black Wins',
    othelloWhiteWins: 'White Wins',
    othelloDraw: 'Draw',
    othelloExactWin: 'WIN',
    othelloExactLoss: 'LOSS',
    othelloExactDraw: 'DRAW',
    othelloBlackAdvantage: 'Black Advantage',
    othelloWhiteAdvantage: 'White Advantage',
    othelloSetupDesc: 'Click or drag-paint discs, erase, or block Void squares, then set side to move.',
    othelloShapeLabel: 'Board Shape',
    othelloShapeStandard: 'Standard 8x8',
    othelloShapeCross: 'Cross 48',
    othelloShapeOctagon: 'Octagon 52',
    othelloShapeMini6: 'Mini 6x6',
    othelloShapeDonut: 'Center Void',
    othelloShapeCustom: 'Custom',
    othelloVoidTool: 'Block',
    othelloStartSwapTooltip: 'Swap starting discs (W-B / B-W)',
    othelloStartWB: 'Start: W-B',
    othelloStartBW: 'Start: B-W',
    othelloStartWBShort: 'W-B',
    othelloStartBWShort: 'B-W',
    forcedCaptureOn: 'Forced Capture: ON',
    forcedCaptureOff: 'Forced Capture: OFF',
    forcedShortOn: 'Forced ON',
    forcedShortOff: 'Forced OFF',
    forcedCaptureDescOn: 'Mandatory capture is active whenever any jump exists.',
    forcedCaptureDescOff: 'Captures are optional; partial jump stops are allowed.',
    mySideLabel: 'My Side',
    mySideRed: 'Red',
    mySideBlack: 'Black',
    calculateBestMove: 'Analyze',
    stopSearch: 'Stop',
    calculating: 'Thinking...',
    bestMove: 'Best Move',
    expectedReply: 'Likely Reply',
    noLegalMoves: 'No Legal Moves',
    gameOverNoMovesDesc: 'The active side has no pieces left or all moves are blocked.',
    captureCount: 'Capture',
    promotesBadge: 'King',
    eval: 'Score',
    depth: 'Depth',
    speed: 'Speed',
    time: 'Time',
    nodes: 'Nodes',
    topCandidates: 'Alternative Moves',
    pvLine: 'Projected Line (PV)',
    pvPreviewBanner: 'Previewing Line — Return to Live Board to play',
    exitPreview: 'Return to Live',
    multiJumpBanner: 'Multi-Jump — Select next landing square',
    multiJumpOptionalStopHint: 'Free capture active: continue jumping or finish here.',
    finishJumpHere: 'Finish Here',
    cancelChain: 'Cancel',
    turnToMove: 'Side to Move',
    redTurn: 'Red Turn',
    blackTurn: 'Black Turn',
    rulesetAndRules: 'Ruleset',
    customRules: 'Custom',
    startingRowsLabel: 'Starting Rows per Side',
    firstMoveLabel: 'First Side to Move',
    searchControl: 'Search Profile',
    fast: 'Fast',
    deep: 'Standard',
    ultra: 'Ultra',
    fixedDepth: 'Fixed',
    moveHistory: 'Move History',
    noMovesYet: 'No moves recorded yet',
    startPosition: 'Initial Position',
    setupMode: 'Setup',
    exitSetupMode: 'Done',
    setupModeBannerTitle: 'Board Setup Mode',
    setupModeBannerDesc: 'Click or drag-paint squares to place pieces and set side to move.',
    selectMoveTool: 'Play',
    redMan: 'Red Man',
    redKing: 'Red King',
    blackMan: 'Black Man',
    blackKing: 'Black King',
    eraser: 'Eraser',
    autoSolve: 'Auto',
    applyBestMove: 'Apply Best Move',
    undo: 'Undo',
    redo: 'Redo',
    resetBoard: 'Reset',
    resetToRuleDefault: 'Default',
    clearBoard: 'Clear',
    flipBoard: 'Flip',
    copyShareLink: 'Share',
    linkCopied: 'Copied',
    coordsToggle: 'Coords',
    coordsAlgebraic: 'A1',
    coordsPdn: 'PDN',
    coordsOff: 'Off',
    themeLabel: 'Board Theme',
    workerMode: 'Worker',
    apiMode: 'API',
    apiFallbackNotice: 'Switched to Server API fallback',
    yourTurnThinkingTitle: 'Your Turn — Thinking...',
    yourTurnReadyTitle: 'Your Turn — Best Move Ready',
    yourTurnReadyDesc: 'Click "Apply Best Move" (Space) or play on the board.',
    yourTurnIdleDesc: 'Run analysis to compute the strongest move.',
    opponentTurnManualTitle: "Opponent's Turn — Move opponent piece",
    opponentTurnManualDesc: "Move the opponent's piece on the board to trigger a counter.",
    analyzeOpponentAnyway: 'Peek Reply',
    peekingOpponentTitle: "Inspecting Opponent's Best Reply",
    winIn: 'Win in',
    lossIn: 'Loss in',
    even: 'Equal',
    redAdvantage: 'Red Advantage',
    blackAdvantage: 'Black Advantage',
    customRulesTitle: 'Custom Rules Configuration',
    close: 'Close',
    applyRules: 'Apply Rules',
    errorBoundaryTitle: 'Workspace Runtime Error',
    errorBoundaryDesc: 'An unexpected rendering issue occurred. Reset the workspace to continue.',
    errorBoundaryReset: 'Reset Workspace',
    ruleFlags: {
      boardSize: 'Board Size (8x8 / 10x10)',
      orthogonal: 'Orthogonal Movement (Turkish)',
      forcedCapture: 'Forced Capture',
      maxCapture: 'Maximum Capture Quantity Required',
      maxCaptureKingPriority: 'King Capture Tie-Breaker (Italian)',
      flyingKing: 'Flying King (Long-Range)',
      kingFlyingFirstCapture: 'Flying King First Capture (Jump #1)',
      kingFlyingChainCapture: 'Flying King Chain Capture (Jump #2+)',
      kingMustLandDirectlyBehind: 'King Lands Directly Behind Victim (Thai)',
      menCaptureBackward: 'Men Capture Backward',
      menMoveSideways: 'Men Move & Capture Sideways',
      menCanCaptureKings: 'Men Can Capture Kings',
      midJumpPromotion: 'Mid-Jump Promotion & Continuation (Russian)',
      removeCapturedDuringJump: 'Remove Captured Pieces Immediately Mid-Jump',
    },
  },
};

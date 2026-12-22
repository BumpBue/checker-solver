export type Locale = 'th' | 'en';

export interface Dictionary {
  appTitle: string;
  appSubtitle: string;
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
    appTitle: 'Checkers Master Solver',
    appSubtitle: 'สตูดิโอวิเคราะห์กลยุทธ์หมากฮอสและคำนวณตาเดินที่ดีที่สุด',
    forcedCaptureOn: 'บังคับกิน: เปิด',
    forcedCaptureOff: 'บังคับกิน: ปิด (อิสระ)',
    forcedShortOn: 'บังคับกิน',
    forcedShortOff: 'กินอิสระ',
    forcedCaptureDescOn: 'เมื่อมีจังหวะกิน ต้องเลือกเดินตากินเท่านั้น',
    forcedCaptureDescOff: 'เลือกเดินปกติหรือหยุดระหว่างกินหลายต่อได้',
    mySideLabel: 'ฝั่งของฉัน',
    mySideRed: 'แดง',
    mySideBlack: 'ดำ',
    calculateBestMove: 'คำนวณตาเดินที่ดีที่สุด',
    stopSearch: 'หยุดคำนวณ',
    calculating: 'กำลังคิด...',
    bestMove: 'ตาเดินที่ดีที่สุด',
    expectedReply: 'คาดการณ์คู่แข่ง',
    noLegalMoves: 'ไม่มีตาเดินที่ถูกกติกา',
    gameOverNoMovesDesc: 'ฝ่ายที่ต้องเดินไม่มีหมากหรือถูกปิดตาเดินทั้งหมด',
    captureCount: 'กิน',
    promotesBadge: 'เข้าฮอส',
    eval: 'ประเมิน',
    depth: 'ความลึก',
    speed: 'ความเร็ว',
    time: 'เวลา',
    nodes: 'โหนด',
    topCandidates: 'ตัวเลือกรองที่น่าสนใจ',
    pvLine: 'แนวทางเดินต่อเนื่อง (PV Line)',
    pvPreviewBanner: 'กำลังจำลองแนวทางเดิน — ป้องกันการขยับกระดานจริงชั่วคราว',
    exitPreview: 'กลับสู่กระดานหลัก',
    multiJumpBanner: 'กำลังกินหลายต่อ — เลือกช่องลงถัดไปให้ครบชุด',
    multiJumpOptionalStopHint: 'กติกากินอิสระ: กินต่อหรือกดจบตานี้ได้ทันที',
    finishJumpHere: 'หยุดกินที่ช่องนี้',
    cancelChain: 'ยกเลิก',
    turnToMove: 'ฝ่ายที่เดิน',
    redTurn: 'ตาแดง',
    blackTurn: 'ตาดำ',
    rulesetAndRules: 'กติกาหมากฮอส',
    customRules: 'ตั้งค่ากติกา',
    startingRowsLabel: 'จำนวนแถวเริ่มต้นต่อฝั่ง',
    firstMoveLabel: 'ฝ่ายเริ่มเดินก่อน',
    searchControl: 'ความลึกการวิเคราะห์',
    fast: 'เร็ว',
    deep: 'มาตรฐาน',
    ultra: 'ลึกพิเศษ',
    fixedDepth: 'ล็อกความลึก',
    moveHistory: 'ประวัติตาเดิน',
    noMovesYet: 'ยังไม่มีประวัติตาเดิน',
    startPosition: 'กระดานเริ่มต้น',
    setupMode: 'จัดวางหมาก',
    exitSetupMode: 'เสร็จสิ้นการจัดวาง',
    setupModeBannerTitle: 'โหมดจัดวางกระดาน (Setup Mode)',
    setupModeBannerDesc: 'คลิกหรือลากระบายเพื่อวาง/ลบหมาก และกำหนดฝ่ายที่จะเดินต่อไป',
    selectMoveTool: 'โหมดเดินหมาก',
    redMan: 'เบี้ยแดง',
    redKing: 'ฮอสแดง',
    blackMan: 'เบี้ยดำ',
    blackKing: 'ฮอสดำ',
    eraser: 'ยางลบ',
    autoSolve: 'วิเคราะห์อัตโนมัติ',
    applyBestMove: 'เดินตามตาแนะนำ',
    undo: 'ย้อนกลับ',
    redo: 'ทำซ้ำ',
    resetBoard: 'เริ่มใหม่',
    resetToRuleDefault: 'รีเซ็ตตามกติกา',
    clearBoard: 'ล้างกระดาน',
    flipBoard: 'กลับด้าน',
    copyShareLink: 'แชร์ลิงก์',
    linkCopied: 'คัดลอกแล้ว',
    coordsToggle: 'พิกัดช่อง',
    coordsAlgebraic: 'A1',
    coordsPdn: 'PDN',
    coordsOff: 'ปิด',
    themeLabel: 'ธีมกระดาน',
    workerMode: 'Worker',
    apiMode: 'API',
    apiFallbackNotice: 'สลับใช้ Server API อัตโนมัติ',
    yourTurnThinkingTitle: 'ตาของคุณ — กำลังคำนวณตาที่ดีที่สุด...',
    yourTurnReadyTitle: 'ตาของคุณ — พร้อมเดินตามตาแนะนำ',
    yourTurnReadyDesc: 'กดปุ่ม "เดินตามตาแนะนำ" (หรือ Space) หรือขยับหมากบนกระดาน',
    yourTurnIdleDesc: 'กดคำนวณตาเดินที่ดีที่สุดเพื่อดูแนวทางแนะนำ',
    opponentTurnManualTitle: 'ตาคู่แข่ง — ขยับหมากคู่แข่งบนกระดานเพื่อคำนวณตาโต้กลับ',
    opponentTurnManualDesc: 'คลิกหรือลากหมากคู่แข่งตามตาที่เดินจริง ระบบจะวิเคราะห์ตาโต้กลับให้ทันที',
    analyzeOpponentAnyway: 'ดูแนวทางของคู่แข่งชั่วคราว',
    peekingOpponentTitle: 'กำลังส่องตาที่ดีที่สุดของฝั่งคู่แข่ง',
    winIn: 'ชนะใน',
    lossIn: 'แพ้ใน',
    even: 'สูสี',
    redAdvantage: 'แดงได้เปรียบ',
    blackAdvantage: 'ดำได้เปรียบ',
    customRulesTitle: 'ปรับแต่งกติกาแบบละเอียด',
    close: 'ปิด',
    applyRules: 'บันทึกกติกา',
    errorBoundaryTitle: 'เกิดข้อผิดพลาดในหน้าวิเคราะห์',
    errorBoundaryDesc: 'ระบบตรวจพบข้อผิดพลาดที่ไม่คาดคิด คุณสามารถรีเซ็ตกระดานเพื่อใช้งานต่อได้ทันที',
    errorBoundaryReset: 'รีเซ็ตและกลับสู่หน้าวิเคราะห์',
    ruleFlags: {
      boardSize: 'ขนาดกระดาน (8x8 / 10x10)',
      orthogonal: 'เดินแนวตั้ง-แนวนอน (ตุรกี)',
      forcedCapture: 'บังคับกิน (Forced Capture)',
      maxCapture: 'ต้องกินจำนวนมากที่สุด (Max Capture)',
      maxCaptureKingPriority: 'กินฮอสก่อนเมื่อจำนวนเท่ากัน (อิตาลี)',
      flyingKing: 'ฮอสเดิน/กินระยะไกลได้ (Flying King)',
      kingMustLandDirectlyBehind: 'ฮอสต้องลงช่องถัดหลังตัวที่กินทันที (ไทย)',
      menCaptureBackward: 'เบี้ยธรรมดากินถอยหลังได้',
      menMoveSideways: 'เบี้ยธรรมดาเดิน/กินด้านข้างได้',
      menCanCaptureKings: 'เบี้ยธรรมดากินฮอสได้',
      midJumpPromotion: 'เข้าฮอสกลางทางแล้วกินต่อเป็นฮอสทันที (รัสเซีย)',
      removeCapturedDuringJump: 'หยิบหมากที่ถูกกินออกทันทีระหว่างกินหลายต่อ',
    },
  },
  en: {
    appTitle: 'Checkers Master Solver',
    appSubtitle: 'Tactical Draughts Analysis Studio & Best Move Engine',
    forcedCaptureOn: 'Forced Capture: ON',
    forcedCaptureOff: 'Forced Capture: OFF',
    forcedShortOn: 'Forced ON',
    forcedShortOff: 'Forced OFF',
    forcedCaptureDescOn: 'Mandatory capture is enforced whenever any legal jump exists.',
    forcedCaptureDescOff: 'Captures are optional; partial jump stops and formation defense active.',
    mySideLabel: 'My Side',
    mySideRed: 'Red',
    mySideBlack: 'Black',
    calculateBestMove: 'Calculate Best Move',
    stopSearch: 'Stop',
    calculating: 'Thinking...',
    bestMove: 'Best Move',
    expectedReply: 'Expected Reply',
    noLegalMoves: 'No legal moves',
    gameOverNoMovesDesc: 'The active side has no remaining pieces or all moves are blocked.',
    captureCount: 'Capture',
    promotesBadge: 'King',
    eval: 'Score',
    depth: 'Depth',
    speed: 'Speed',
    time: 'Time',
    nodes: 'Nodes',
    topCandidates: 'Alternative Candidates',
    pvLine: 'Principal Variation (PV Line)',
    pvPreviewBanner: 'Previewing Line — Return to Live Board to make moves',
    exitPreview: 'Return to Live Board',
    multiJumpBanner: 'Multi-Jump Chain — Select the next landing square',
    multiJumpOptionalStopHint: 'Free capture active: continue jumping or finish move here.',
    finishJumpHere: 'Finish Move Here',
    cancelChain: 'Cancel',
    turnToMove: 'Side to Move',
    redTurn: 'Red to Move',
    blackTurn: 'Black to Move',
    rulesetAndRules: 'Ruleset',
    customRules: 'Custom Rules',
    startingRowsLabel: 'Starting Rows per Side',
    firstMoveLabel: 'First Side to Move',
    searchControl: 'Engine Depth / Time',
    fast: 'Fast',
    deep: 'Standard',
    ultra: 'Ultra',
    fixedDepth: 'Fixed',
    moveHistory: 'Move History',
    noMovesYet: 'No moves recorded yet',
    startPosition: 'Initial Position',
    setupMode: 'Setup Mode',
    exitSetupMode: 'Done Setup',
    setupModeBannerTitle: 'Board Setup Mode',
    setupModeBannerDesc: 'Click or drag-paint squares to place pieces and choose side to move.',
    selectMoveTool: 'Play / Analyze',
    redMan: 'Red Man',
    redKing: 'Red King',
    blackMan: 'Black Man',
    blackKing: 'Black King',
    eraser: 'Eraser',
    autoSolve: 'Auto-Solve',
    applyBestMove: 'Apply Best Move',
    undo: 'Undo',
    redo: 'Redo',
    resetBoard: 'Reset',
    resetToRuleDefault: 'Reset Default',
    clearBoard: 'Clear Board',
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
    apiFallbackNotice: 'Using Server API fallback',
    yourTurnThinkingTitle: 'Your Turn — Calculating Best Move...',
    yourTurnReadyTitle: 'Your Turn — Best Move Ready',
    yourTurnReadyDesc: 'Click "Apply Best Move" (or press Space) or play directly on the board.',
    yourTurnIdleDesc: 'Run analysis to compute the strongest tactical continuation.',
    opponentTurnManualTitle: "Opponent's Turn — Move opponent piece on board to trigger counter",
    opponentTurnManualDesc: "Enter the opponent's move via click or drag-and-drop; the solver will respond automatically.",
    analyzeOpponentAnyway: 'Peek Opponent Best Move',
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
    errorBoundaryDesc: 'An unexpected rendering issue occurred. Reset the solver workspace to continue.',
    errorBoundaryReset: 'Reset Solver Workspace',
    ruleFlags: {
      boardSize: 'Board Size (8x8 / 10x10)',
      orthogonal: 'Orthogonal Movement (Turkish)',
      forcedCapture: 'Forced Capture',
      maxCapture: 'Maximum Capture Quantity Required',
      maxCaptureKingPriority: 'King Capture Priority Tie-Breaker (Italian)',
      flyingKing: 'Flying King (Long-Range)',
      kingMustLandDirectlyBehind: 'King Lands Directly Behind Captured Piece (Thai)',
      menCaptureBackward: 'Men Capture Backward',
      menMoveSideways: 'Men Move & Capture Sideways',
      menCanCaptureKings: 'Men Can Capture Kings',
      midJumpPromotion: 'Mid-Jump Promotion & Continuation (Russian)',
      removeCapturedDuringJump: 'Remove Captured Pieces Immediately Mid-Jump',
    },
  },
};

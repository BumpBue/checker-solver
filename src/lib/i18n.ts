export type Locale = 'th' | 'en';

export interface Dictionary {
  appTitle: string;
  appSubtitle: string;
  forcedCaptureOn: string;
  forcedCaptureOff: string;
  forcedCaptureDescOn: string;
  forcedCaptureDescOff: string;
  calculateBestMove: string;
  stopSearch: string;
  calculating: string;
  bestMove: string;
  noLegalMoves: string;
  captureCount: string;
  eval: string;
  depth: string;
  speed: string;
  time: string;
  topCandidates: string;
  pvLine: string;
  pvPreviewBanner: string;
  exitPreview: string;
  turnToMove: string;
  redTurn: string;
  blackTurn: string;
  lockTurn: string;
  unlockTurn: string;
  rulesetAndRules: string;
  customRules: string;
  searchControl: string;
  fast: string;
  deep: string;
  ultra: string;
  fixedDepth: string;
  moveHistory: string;
  noMovesYet: string;
  startPosition: string;
  boardEditor: string;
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
  clearBoard: string;
  flipBoard: string;
  copyShareLink: string;
  linkCopied: string;
  coordsToggle: string;
  themeLabel: string;
  workerMode: string;
  apiMode: string;
  strategySideLabel: string;
  playAsRed: string;
  playAsRedDesc: string;
  playAsBlack: string;
  playAsBlackDesc: string;
  analyzeBoth: string;
  analyzeBothDesc: string;
  calculatingForRed: string;
  calculatingForBlack: string;
  strategyReadyForRed: string;
  strategyReadyForBlack: string;
  opponentTurnManualTitle: string;
  opponentTurnManualDesc: string;
  analyzeOpponentAnyway: string;
  winIn: string;
  lossIn: string;
  even: string;
  redAdvantage: string;
  blackAdvantage: string;
  customRulesTitle: string;
  close: string;
  applyRules: string;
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
    appSubtitle: 'เครื่องมือวิเคราะห์หมากฮอสและคำนวณตาเดินที่ดีที่สุด',
    forcedCaptureOn: 'บังคับกิน: เปิด',
    forcedCaptureOff: 'บังคับกิน: ปิด (กินอิสระ)',
    forcedCaptureDescOn: 'เมื่อมีจังหวะกิน ต้องเลือกเดินตากินเท่านั้น',
    forcedCaptureDescOff: 'เลือกเดินปกติหรือหยุดระหว่างการกินหลายต่อได้ (คำนวณการป้องกันหมากแขวน)',
    calculateBestMove: 'คำนวณตาเดินที่ดีที่สุด',
    stopSearch: 'หยุดการคำนวณ',
    calculating: 'กำลังวิเคราะห์...',
    bestMove: 'ตาเดินแนะนำ',
    noLegalMoves: 'ไม่มีตาเดินที่ถูกกติกา',
    captureCount: 'กิน',
    eval: 'คะแนน',
    depth: 'ความลึก',
    speed: 'ความเร็ว',
    time: 'เวลา',
    topCandidates: '3 อันดับตาเดินที่ดีที่สุด',
    pvLine: 'แนวทางเดินต่อเนื่อง (PV)',
    pvPreviewBanner: 'กำลังแสดงตัวอย่างกระดานในอนาคต',
    exitPreview: 'กลับสู่กระดานจริง',
    turnToMove: 'ฝ่ายที่ต้องเดิน',
    redTurn: 'ฝ่ายแดงเดิน',
    blackTurn: 'ฝ่ายดำเดิน',
    lockTurn: 'ล็อกฝ่ายที่เดิน',
    unlockTurn: 'สลับฝ่ายอัตโนมัติ',
    rulesetAndRules: 'กติกาและการบังคับกิน',
    customRules: 'ปรับแต่งกติกา',
    searchControl: 'ระดับการคำนวณ',
    fast: 'เร็ว (1.5วิ)',
    deep: 'ลึก (3.5วิ)',
    ultra: 'สูงสุด (8วิ)',
    fixedDepth: 'กำหนดความลึก',
    moveHistory: 'ประวัติตาเดิน',
    noMovesYet: 'ยังไม่มีการเดินหมาก',
    startPosition: 'ตำแหน่งเริ่มต้น',
    boardEditor: 'โหมดจัดวางหมาก',
    selectMoveTool: 'เลือก / เดินหมาก',
    redMan: 'เบี้ยแดง',
    redKing: 'ฮอสแดง',
    blackMan: 'เบี้ยดำ',
    blackKing: 'ฮอสดำ',
    eraser: 'ลบหมาก',
    autoSolve: 'คำนวณอัตโนมัติ (Live)',
    applyBestMove: 'เดินตามตาแนะนำ',
    undo: 'ย้อนกลับ',
    redo: 'ทำซ้ำ',
    resetBoard: 'ตั้งกระดานเริ่มต้น',
    clearBoard: 'ล้างกระดาน',
    flipBoard: 'กลับด้านกระดาน',
    copyShareLink: 'คัดลอกลิงก์กระดาน',
    linkCopied: 'คัดลอกลิงก์แล้ว',
    coordsToggle: 'สลับพิกัด (A1 / PDN)',
    themeLabel: 'ธีมกระดาน',
    workerMode: 'ประมวลผลในเครื่อง (Worker)',
    apiMode: 'ประมวลผลผ่านเซิร์ฟเวอร์ (API)',
    strategySideLabel: 'เลือกฝั่งที่ต้องการให้ช่วยคิด',
    playAsRed: 'เล่นฝั่งแดง',
    playAsRedDesc: 'ช่วยคิดฝั่งแดง / ดำเดินเอง',
    playAsBlack: 'เล่นฝั่งดำ',
    playAsBlackDesc: 'ช่วยคิดฝั่งดำ / แดงเดินเอง',
    analyzeBoth: 'วิเคราะห์ทั้ง 2 ฝั่ง',
    analyzeBothDesc: 'วิเคราะห์อิสระทุกตา',
    calculatingForRed: 'กำลังคำนวณกลยุทธ์ให้ฝั่งแดง...',
    calculatingForBlack: 'กำลังคำนวณกลยุทธ์ให้ฝั่งดำ...',
    strategyReadyForRed: 'กลยุทธ์แนะนำสำหรับฝั่งแดง',
    strategyReadyForBlack: 'กลยุทธ์แนะนำสำหรับฝั่งดำ',
    opponentTurnManualTitle: 'ตาฝั่งตรงข้าม (แมนนวล)',
    opponentTurnManualDesc: 'ขยับหมากคู่แข่งบนกระดานตามจริง จากนั้นระบบจะคำนวณตาโต้กลับให้อัตโนมัติ',
    analyzeOpponentAnyway: 'วิเคราะห์ตาคู่แข่งดูชั่วคราว',
    winIn: 'ชนะใน',
    lossIn: 'แพ้ใน',
    even: 'สูสี',
    redAdvantage: 'แดงได้เปรียบ',
    blackAdvantage: 'ดำได้เปรียบ',
    customRulesTitle: 'ตั้งค่ากติกาแบบละเอียด',
    close: 'ปิด',
    applyRules: 'นำไปใช้',
    ruleFlags: {
      boardSize: 'ขนาดกระดาน (8x8 / 10x10)',
      orthogonal: 'เดินแนวตั้ง-แนวนอน (ตุรกี)',
      forcedCapture: 'บังคับกิน (Forced Capture)',
      maxCapture: 'ต้องกินจำนวนมากที่สุด (Max Capture)',
      maxCaptureKingPriority: 'กินฮอสก่อนเมื่อจำนวนเท่ากัน (อิตาลี)',
      flyingKing: 'ฮอสเดิน/กินระยะไกลได้ (Flying King)',
      kingMustLandDirectlyBehind: 'ฮอสต้องลงหลังตัวที่กินทันที (หมากฮอสไทย)',
      menCaptureBackward: 'เบี้ยธรรมดากินถอยหลังได้',
      menMoveSideways: 'เบี้ยธรรมดาเดิน/กินด้านข้างได้',
      menCanCaptureKings: 'เบี้ยธรรมดากินฮอสได้',
      midJumpPromotion: 'เข้าฮอสกลางคันแล้วกินต่อเป็นฮอสทันที (รัสเซีย)',
      removeCapturedDuringJump: 'นำหมากที่ถูกกินออกทันทีระหว่างกินหลายต่อ',
    },
  },
  en: {
    appTitle: 'Checkers Master Solver',
    appSubtitle: 'High-Precision Best Move Calculator & Tactical Analyzer',
    forcedCaptureOn: 'Forced Capture: ON',
    forcedCaptureOff: 'Forced Capture: OFF (Free)',
    forcedCaptureDescOn: 'Mandatory capture rule is active when any jump exists.',
    forcedCaptureDescOff: 'Optional captures enabled. Evaluates hanging pieces and formation cohesion.',
    calculateBestMove: 'Calculate Best Move',
    stopSearch: 'Stop Calculation',
    calculating: 'Analyzing...',
    bestMove: 'Best Move',
    noLegalMoves: 'No legal moves available',
    captureCount: 'Captures',
    eval: 'Eval',
    depth: 'Depth',
    speed: 'Speed',
    time: 'Time',
    topCandidates: 'Top 3 Candidate Moves',
    pvLine: 'Principal Variation (PV)',
    pvPreviewBanner: 'Previewing future PV position',
    exitPreview: 'Return to Live Board',
    turnToMove: 'Side to Move',
    redTurn: "Red's Turn",
    blackTurn: "Black's Turn",
    lockTurn: 'Turn Locked',
    unlockTurn: 'Auto-Switch Turn',
    rulesetAndRules: 'Ruleset & Capture Policy',
    customRules: 'Custom Rules',
    searchControl: 'Search Depth / Time',
    fast: 'Fast (1.5s)',
    deep: 'Deep (3.5s)',
    ultra: 'Ultra (8s)',
    fixedDepth: 'Fixed Depth',
    moveHistory: 'Move History',
    noMovesYet: 'No moves played yet',
    startPosition: 'Initial Setup',
    boardEditor: 'Board Editor',
    selectMoveTool: 'Select / Move',
    redMan: 'Red Man',
    redKing: 'Red King',
    blackMan: 'Black Man',
    blackKing: 'Black King',
    eraser: 'Eraser',
    autoSolve: 'Live Auto-Solve',
    applyBestMove: 'Apply Best Move',
    undo: 'Undo',
    redo: 'Redo',
    resetBoard: 'Reset Board',
    clearBoard: 'Clear Board',
    flipBoard: 'Flip Board',
    copyShareLink: 'Copy Shareable Link',
    linkCopied: 'Copied',
    coordsToggle: 'Toggle Coords (A1 / PDN)',
    themeLabel: 'Board Theme',
    workerMode: 'Client Worker',
    apiMode: 'Server API',
    strategySideLabel: 'Strategy Side & Workflow',
    playAsRed: 'Play as Red',
    playAsRedDesc: 'My Side: Red / Black Manual',
    playAsBlack: 'Play as Black',
    playAsBlackDesc: 'My Side: Black / Red Manual',
    analyzeBoth: 'Analyze Both',
    analyzeBothDesc: 'Free Analysis',
    calculatingForRed: 'Calculating winning strategy for Red...',
    calculatingForBlack: 'Calculating winning strategy for Black...',
    strategyReadyForRed: 'Winning strategy for Red',
    strategyReadyForBlack: 'Winning strategy for Black',
    opponentTurnManualTitle: "Opponent's Turn (Manual)",
    opponentTurnManualDesc: "Drag or click to enter the opponent's move on the board",
    analyzeOpponentAnyway: 'Analyze Opponent Anyway',
    winIn: 'WIN in',
    lossIn: 'LOSS in',
    even: 'Equal',
    redAdvantage: 'Red Advantage',
    blackAdvantage: 'Black Advantage',
    customRulesTitle: 'Custom Rule Configuration',
    close: 'Close',
    applyRules: 'Apply',
    ruleFlags: {
      boardSize: 'Board Size (8x8 / 10x10)',
      orthogonal: 'Orthogonal Movement (Turkish)',
      forcedCapture: 'Forced Capture',
      maxCapture: 'Maximum Capture Required',
      maxCaptureKingPriority: 'King Capture Tie-Breaker (Italian)',
      flyingKing: 'Flying King (Long-Range)',
      kingMustLandDirectlyBehind: 'King Must Land Directly Behind Victim (Thai)',
      menCaptureBackward: 'Men Capture Backward',
      menMoveSideways: 'Men Move & Capture Sideways',
      menCanCaptureKings: 'Men Can Capture Kings',
      midJumpPromotion: 'Mid-Jump Promotion (Russian)',
      removeCapturedDuringJump: 'Remove Captured Pieces Immediately',
    },
  },
};

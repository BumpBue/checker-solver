import {
  applyOthelloMove,
  cloneOthelloBoard,
  createEmptyOthelloBoard,
  createInitialOthelloBoard,
  formatOthelloSquare,
  getLegalMoves,
  isOthelloGameOver,
  isSquarePlayable,
  normPlayableHi,
  normPlayableLo,
  parseOthelloSquare,
  setSquarePiece,
} from '@/engine/othello/bitboard';
import {
  createOthelloShapeBoard,
  detectOthelloShapeId,
} from '@/engine/othello/shapes';
import {
  OthelloBitboard,
  OthelloColor,
  OthelloSearchResult,
  OthelloShapeId,
} from '@/engine/othello/types';

export type OthelloEditorTool = 'move' | 'black' | 'white' | 'eraser' | 'void';

export interface OthelloHistoryEntry {
  board: OthelloBitboard;
  turn: OthelloColor;
  moveSq: number | null;
  movedBy: OthelloColor | null;
  flippedSquares: number[];
  passedSide: OthelloColor | null;
  notation: string;
}

export interface OthelloCoreState {
  shapeId: OthelloShapeId;
  mirroredStart: boolean;
  board: OthelloBitboard;
  turn: OthelloColor;
  mySide: OthelloColor;
  flipped: boolean;
  isSetupMode: boolean;
  editorTool: OthelloEditorTool;
  history: OthelloHistoryEntry[];
  historyIdx: number;
  pvPreviewIndex: number | null;
  peekOpponentAnalysis: boolean;
  positionEpoch: number;
  activeJobId: number;
  isSearching: boolean;
  searchResult: OthelloSearchResult | null;
  searchResultEpoch: number;
}

export type OthelloAction =
  | { type: 'SWITCH_SHAPE'; shapeId: Exclude<OthelloShapeId, 'custom'> }
  | { type: 'TOGGLE_MIRRORED_START' }
  | { type: 'SET_MY_SIDE'; side: OthelloColor }
  | { type: 'EXECUTE_MOVE'; square: number }
  | { type: 'TOGGLE_SETUP_MODE'; enabled?: boolean }
  | { type: 'SET_EDITOR_TOOL'; tool: OthelloEditorTool }
  | {
      type: 'APPLY_SETUP_BOARD';
      board: OthelloBitboard;
      recordHistory: boolean;
      label?: string;
    }
  | { type: 'SET_TURN'; turn: OthelloColor }
  | { type: 'CLEAR_BOARD' }
  | { type: 'RESET_BOARD' }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'JUMP_HISTORY'; index: number }
  | { type: 'FLIP_BOARD' }
  | { type: 'SET_PV_PREVIEW'; index: number | null }
  | { type: 'ENABLE_OPPONENT_PEEK' }
  | {
      type: 'RESTORE_SHARED_STATE';
      board: OthelloBitboard;
      turn: OthelloColor;
    }
  | { type: 'SEARCH_START'; jobId: number; epoch: number }
  | {
      type: 'SEARCH_PROGRESS';
      jobId: number;
      epoch: number;
      result: OthelloSearchResult;
    }
  | {
      type: 'SEARCH_COMPLETE';
      jobId: number;
      epoch: number;
      result: OthelloSearchResult;
    }
  | { type: 'SEARCH_STOP_OR_ERROR'; jobId?: number };

export function createInitialOthelloState(): OthelloCoreState {
  const initialBoard = createInitialOthelloBoard(false);
  return {
    shapeId: 'standard',
    mirroredStart: false,
    board: initialBoard,
    turn: 'black',
    mySide: 'black',
    flipped: false,
    isSetupMode: false,
    editorTool: 'move',
    history: [
      {
        board: cloneOthelloBoard(initialBoard),
        turn: 'black',
        moveSq: null,
        movedBy: null,
        flippedSquares: [],
        passedSide: null,
        notation: '',
      },
    ],
    historyIdx: 0,
    pvPreviewIndex: null,
    peekOpponentAnalysis: false,
    positionEpoch: 1,
    activeJobId: 0,
    isSearching: false,
    searchResult: null,
    searchResultEpoch: 0,
  };
}

function invalidatePositionState(
  state: OthelloCoreState
): Pick<
  OthelloCoreState,
  | 'pvPreviewIndex'
  | 'peekOpponentAnalysis'
  | 'positionEpoch'
  | 'activeJobId'
  | 'isSearching'
  | 'searchResult'
  | 'searchResultEpoch'
> {
  return {
    pvPreviewIndex: null,
    peekOpponentAnalysis: false,
    positionEpoch: state.positionEpoch + 1,
    activeJobId: 0,
    isSearching: false,
    searchResult: null,
    searchResultEpoch: 0,
  };
}

function detectBoardShape(bb: OthelloBitboard): OthelloShapeId {
  return detectOthelloShapeId(normPlayableLo(bb), normPlayableHi(bb));
}

function buildCustomResetBoard(
  bb: OthelloBitboard,
  mirroredStart = false
): OthelloBitboard {
  const pLo = normPlayableLo(bb);
  const pHi = normPlayableHi(bb);
  let fresh = createEmptyOthelloBoard(pLo, pHi);

  const d4 = parseOthelloSquare('D4')!;
  const e4 = parseOthelloSquare('E4')!;
  const d5 = parseOthelloSquare('D5')!;
  const e5 = parseOthelloSquare('E5')!;

  const primaryDiag: 1 | -1 = mirroredStart ? 1 : -1;
  const secondaryDiag: 1 | -1 = mirroredStart ? -1 : 1;

  if (
    isSquarePlayable(fresh, d4) &&
    isSquarePlayable(fresh, e4) &&
    isSquarePlayable(fresh, d5) &&
    isSquarePlayable(fresh, e5)
  ) {
    fresh = setSquarePiece(fresh, d4, primaryDiag);
    fresh = setSquarePiece(fresh, e4, secondaryDiag);
    fresh = setSquarePiece(fresh, d5, secondaryDiag);
    fresh = setSquarePiece(fresh, e5, primaryDiag);
    return fresh;
  }

  // Fallback ring around center hole for custom masks with blocked center squares
  const ringBlack = mirroredStart
    ? ['D3', 'F4', 'E6', 'C5']
    : ['E3', 'F5', 'D6', 'C4'];
  const ringWhite = mirroredStart
    ? ['E3', 'F5', 'D6', 'C4']
    : ['D3', 'F4', 'E6', 'C5'];
  for (const s of ringBlack) {
    const sq = parseOthelloSquare(s)!;
    if (isSquarePlayable(fresh, sq)) fresh = setSquarePiece(fresh, sq, 1);
  }
  for (const s of ringWhite) {
    const sq = parseOthelloSquare(s)!;
    if (isSquarePlayable(fresh, sq)) fresh = setSquarePiece(fresh, sq, -1);
  }
  return fresh;
}

export function othelloReducer(
  state: OthelloCoreState,
  action: OthelloAction
): OthelloCoreState {
  switch (action.type) {
    case 'SWITCH_SHAPE': {
      const fresh = createOthelloShapeBoard(action.shapeId, state.mirroredStart);
      return {
        ...state,
        ...invalidatePositionState(state),
        shapeId: action.shapeId,
        board: fresh,
        turn: 'black',
        isSetupMode: false,
        editorTool: 'move',
        history: [
          {
            board: cloneOthelloBoard(fresh),
            turn: 'black',
            moveSq: null,
            movedBy: null,
            flippedSquares: [],
            passedSide: null,
            notation: '',
          },
        ],
        historyIdx: 0,
      };
    }

    case 'TOGGLE_MIRRORED_START': {
      const nextMirrored = !state.mirroredStart;
      const fresh =
        state.shapeId !== 'custom'
          ? createOthelloShapeBoard(state.shapeId, nextMirrored)
          : buildCustomResetBoard(state.board, nextMirrored);
      return {
        ...state,
        ...invalidatePositionState(state),
        mirroredStart: nextMirrored,
        board: fresh,
        turn: 'black',
        history: [
          {
            board: cloneOthelloBoard(fresh),
            turn: 'black',
            moveSq: null,
            movedBy: null,
            flippedSquares: [],
            passedSide: null,
            notation: '',
          },
        ],
        historyIdx: 0,
      };
    }

    case 'SET_MY_SIDE': {
      if (state.mySide === action.side) return state;
      return {
        ...state,
        ...invalidatePositionState(state),
        mySide: action.side,
      };
    }

    case 'EXECUTE_MOVE': {
      if (state.isSetupMode || state.pvPreviewIndex !== null) return state;
      const applied = applyOthelloMove(state.board, state.turn, action.square);
      if (!applied) return state;

      const opp: OthelloColor = state.turn === 'black' ? 'white' : 'black';
      const baseNot = formatOthelloSquare(action.square);
      const notation = applied.passed ? `${baseNot} (PASS)` : baseNot;

      const sliced = state.history.slice(0, state.historyIdx + 1);
      const nextHistory: OthelloHistoryEntry[] = [
        ...sliced,
        {
          board: cloneOthelloBoard(applied.board),
          turn: applied.nextTurn,
          moveSq: action.square,
          movedBy: state.turn,
          flippedSquares: applied.flippedSquares,
          passedSide: applied.passed ? opp : null,
          notation,
        },
      ];

      return {
        ...state,
        ...invalidatePositionState(state),
        board: applied.board,
        turn: applied.nextTurn,
        history: nextHistory,
        historyIdx: nextHistory.length - 1,
      };
    }

    case 'TOGGLE_SETUP_MODE': {
      const nextSetup =
        action.enabled !== undefined ? action.enabled : !state.isSetupMode;
      if (nextSetup === state.isSetupMode) return state;
      return {
        ...state,
        ...invalidatePositionState(state),
        isSetupMode: nextSetup,
        editorTool: nextSetup ? 'black' : 'move',
      };
    }

    case 'SET_EDITOR_TOOL': {
      const nextSetup = action.tool !== 'move';
      return {
        ...state,
        pvPreviewIndex: null,
        isSetupMode: nextSetup,
        editorTool: action.tool,
      };
    }

    case 'APPLY_SETUP_BOARD': {
      const nextBoard = cloneOthelloBoard(action.board);
      const nextShapeId = detectBoardShape(nextBoard);
      if (!action.recordHistory) {
        return {
          ...state,
          ...invalidatePositionState(state),
          shapeId: nextShapeId,
          board: nextBoard,
        };
      }
      const sliced = state.history.slice(0, state.historyIdx + 1);
      const nextHistory: OthelloHistoryEntry[] = [
        ...sliced,
        {
          board: cloneOthelloBoard(nextBoard),
          turn: state.turn,
          moveSq: null,
          movedBy: null,
          flippedSquares: [],
          passedSide: null,
          notation: action.label ?? 'Setup',
        },
      ];
      return {
        ...state,
        ...invalidatePositionState(state),
        shapeId: nextShapeId,
        board: nextBoard,
        history: nextHistory,
        historyIdx: nextHistory.length - 1,
      };
    }

    case 'SET_TURN': {
      if (state.turn === action.turn) return state;
      const sliced = state.history.slice(0, state.historyIdx + 1);
      const nextHistory: OthelloHistoryEntry[] = [
        ...sliced,
        {
          board: cloneOthelloBoard(state.board),
          turn: action.turn,
          moveSq: null,
          movedBy: null,
          flippedSquares: [],
          passedSide: null,
          notation: action.turn === 'black' ? 'Turn: Black' : 'Turn: White',
        },
      ];
      return {
        ...state,
        ...invalidatePositionState(state),
        turn: action.turn,
        history: nextHistory,
        historyIdx: nextHistory.length - 1,
      };
    }

    case 'CLEAR_BOARD': {
      const empty = createEmptyOthelloBoard(
        normPlayableLo(state.board),
        normPlayableHi(state.board)
      );
      const sliced = state.history.slice(0, state.historyIdx + 1);
      const nextHistory: OthelloHistoryEntry[] = [
        ...sliced,
        {
          board: cloneOthelloBoard(empty),
          turn: state.turn,
          moveSq: null,
          movedBy: null,
          flippedSquares: [],
          passedSide: null,
          notation: 'Clear',
        },
      ];
      return {
        ...state,
        ...invalidatePositionState(state),
        board: empty,
        isSetupMode: true,
        editorTool: state.editorTool === 'move' ? 'black' : state.editorTool,
        history: nextHistory,
        historyIdx: nextHistory.length - 1,
      };
    }

    case 'RESET_BOARD': {
      const fresh =
        state.shapeId !== 'custom'
          ? createOthelloShapeBoard(state.shapeId, state.mirroredStart)
          : buildCustomResetBoard(state.board, state.mirroredStart);
      return {
        ...state,
        ...invalidatePositionState(state),
        board: fresh,
        turn: 'black',
        history: [
          {
            board: cloneOthelloBoard(fresh),
            turn: 'black',
            moveSq: null,
            movedBy: null,
            flippedSquares: [],
            passedSide: null,
            notation: '',
          },
        ],
        historyIdx: 0,
      };
    }

    case 'UNDO': {
      if (state.historyIdx <= 0) return state;
      const nextIdx = state.historyIdx - 1;
      const entry = state.history[nextIdx];
      const restored = cloneOthelloBoard(entry.board);
      return {
        ...state,
        ...invalidatePositionState(state),
        shapeId: detectBoardShape(restored),
        board: restored,
        turn: entry.turn,
        historyIdx: nextIdx,
      };
    }

    case 'REDO': {
      if (state.historyIdx >= state.history.length - 1) return state;
      const nextIdx = state.historyIdx + 1;
      const entry = state.history[nextIdx];
      const restored = cloneOthelloBoard(entry.board);
      return {
        ...state,
        ...invalidatePositionState(state),
        shapeId: detectBoardShape(restored),
        board: restored,
        turn: entry.turn,
        historyIdx: nextIdx,
      };
    }

    case 'JUMP_HISTORY': {
      if (action.index < 0 || action.index >= state.history.length) return state;
      if (action.index === state.historyIdx && state.pvPreviewIndex === null) {
        return state;
      }
      const entry = state.history[action.index];
      const restored = cloneOthelloBoard(entry.board);
      return {
        ...state,
        ...invalidatePositionState(state),
        shapeId: detectBoardShape(restored),
        board: restored,
        turn: entry.turn,
        historyIdx: action.index,
      };
    }

    case 'FLIP_BOARD': {
      return {
        ...state,
        flipped: !state.flipped,
      };
    }

    case 'SET_PV_PREVIEW': {
      return {
        ...state,
        pvPreviewIndex: action.index,
      };
    }

    case 'ENABLE_OPPONENT_PEEK': {
      return {
        ...state,
        pvPreviewIndex: null,
        peekOpponentAnalysis: true,
      };
    }

    case 'RESTORE_SHARED_STATE': {
      const safeBoard = cloneOthelloBoard(action.board);
      const nextShapeId = detectBoardShape(safeBoard);
      return {
        ...state,
        ...invalidatePositionState(state),
        shapeId: nextShapeId,
        board: safeBoard,
        turn: action.turn,
        mySide: action.turn,
        isSetupMode: false,
        editorTool: 'move',
        history: [
          {
            board: cloneOthelloBoard(safeBoard),
            turn: action.turn,
            moveSq: null,
            movedBy: null,
            flippedSquares: [],
            passedSide: null,
            notation: '',
          },
        ],
        historyIdx: 0,
      };
    }

    case 'SEARCH_START': {
      if (action.epoch !== state.positionEpoch) return state;
      if (action.jobId <= state.activeJobId) return state;
      return {
        ...state,
        activeJobId: action.jobId,
        isSearching: true,
      };
    }

    case 'SEARCH_PROGRESS': {
      if (
        action.jobId !== state.activeJobId ||
        action.epoch !== state.positionEpoch
      ) {
        return state;
      }
      return {
        ...state,
        searchResult: action.result,
        searchResultEpoch: action.epoch,
      };
    }

    case 'SEARCH_COMPLETE': {
      if (
        action.jobId !== state.activeJobId ||
        action.epoch !== state.positionEpoch
      ) {
        return state;
      }
      return {
        ...state,
        isSearching: false,
        searchResult: action.result,
        searchResultEpoch: action.epoch,
      };
    }

    case 'SEARCH_STOP_OR_ERROR': {
      if (
        action.jobId !== undefined &&
        action.jobId !== state.activeJobId
      ) {
        return state;
      }
      return {
        ...state,
        isSearching: false,
      };
    }

    default:
      return state;
  }
}

export function getEffectiveOthelloResult(
  state: OthelloCoreState
): OthelloSearchResult | null {
  if (!state.searchResult) return null;
  if (state.searchResultEpoch !== state.positionEpoch) return null;
  if (state.isSetupMode) return null;
  if (state.turn !== state.mySide && !state.peekOpponentAnalysis) return null;
  return state.searchResult;
}

export function shouldAutoRunOthelloSolver(
  state: OthelloCoreState,
  autoSolve: boolean
): boolean {
  if (!autoSolve) return false;
  if (state.isSetupMode) return false;
  if (state.pvPreviewIndex !== null) return false;
  if (state.turn !== state.mySide && !state.peekOpponentAnalysis) return false;
  if (isOthelloGameOver(state.board)) return false;
  if (getLegalMoves(state.board, state.turn).length === 0) return false;
  return true;
}

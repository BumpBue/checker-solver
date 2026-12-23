import {
  applyMove,
  cloneBoard,
  createInitialBoard,
  formatMoveNotation,
} from '@/engine/board';
import {
  canKingFlyChainCapture,
  canKingFlyFirstCapture,
  getRulePreset,
} from '@/engine/rules';
import {
  Color,
  Move,
  oppositeColor,
  RuleConfig,
  SearchResult,
} from '@/engine/types';
import { ChainState, isMidChainCapture } from './multiJump';

export type EditorTool =
  | 'move'
  | 'red_man'
  | 'red_king'
  | 'black_man'
  | 'black_king'
  | 'eraser';

export type CoordMode = 'algebraic' | 'pdn' | 'none';
export type SearchPreset = 'fast' | 'deep' | 'ultra' | 'fixed';

export interface HistoryEntry {
  board: Int8Array;
  turn: Color;
  move: Move | null;
  notation: string;
}

export interface SolverCoreState {
  rule: RuleConfig;
  board: Int8Array;
  turn: Color;
  mySide: Color;
  flipped: boolean;
  isSetupMode: boolean;
  editorTool: EditorTool;
  history: HistoryEntry[];
  historyIdx: number;
  chainState: ChainState | null;
  pvPreviewIndex: number | null;
  candidatePreviewMove: Move | null;
  peekOpponentAnalysis: boolean;
  positionEpoch: number;
  activeJobId: number;
  isSearching: boolean;
  searchResult: SearchResult | null;
  searchResultEpoch: number;
  lastMoveWasDragged: boolean;
}

export type SolverAction =
  | { type: 'SWITCH_PRESET'; presetId: string }
  | { type: 'APPLY_CUSTOM_RULES'; rule: RuleConfig }
  | { type: 'TOGGLE_FORCED_CAPTURE' }
  | { type: 'SET_MY_SIDE'; side: Color }
  | { type: 'EXECUTE_MOVE'; move: Move; wasDragged?: boolean }
  | { type: 'SET_CHAIN_STATE'; chainState: ChainState | null }
  | { type: 'TOGGLE_SETUP_MODE'; enabled?: boolean }
  | { type: 'SET_EDITOR_TOOL'; tool: EditorTool }
  | { type: 'APPLY_SETUP_BOARD'; board: Int8Array; recordHistory: boolean; label?: string }
  | { type: 'SET_TURN'; turn: Color }
  | { type: 'CLEAR_BOARD' }
  | { type: 'RESET_BOARD' }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'JUMP_HISTORY'; index: number }
  | { type: 'FLIP_BOARD' }
  | { type: 'SET_PV_PREVIEW'; index: number | null }
  | { type: 'SET_CANDIDATE_PREVIEW'; move: Move | null }
  | { type: 'ENABLE_OPPONENT_PEEK' }
  | {
      type: 'RESTORE_SHARED_STATE';
      board: Int8Array;
      turn: Color;
      rule: RuleConfig;
    }
  | { type: 'SEARCH_START'; jobId: number; epoch: number }
  | { type: 'SEARCH_PROGRESS'; jobId: number; epoch: number; result: SearchResult }
  | { type: 'SEARCH_COMPLETE'; jobId: number; epoch: number; result: SearchResult }
  | { type: 'SEARCH_STOP_OR_ERROR'; jobId?: number };

export function createInitialSolverState(defaultPresetId = 'thai'): SolverCoreState {
  const rule = getRulePreset(defaultPresetId);
  const initialBoard = createInitialBoard(rule);
  const initialTurn = rule.firstMoveColor;
  // Default My Side to the starting side so the solver provides immediate tactical guidance on boot
  const mySide: Color = initialTurn;

  return {
    rule,
    board: initialBoard,
    turn: initialTurn,
    mySide,
    flipped: mySide === 'black',
    isSetupMode: false,
    editorTool: 'move',
    history: [
      {
        board: cloneBoard(initialBoard),
        turn: initialTurn,
        move: null,
        notation: '',
      },
    ],
    historyIdx: 0,
    chainState: null,
    pvPreviewIndex: null,
    candidatePreviewMove: null,
    peekOpponentAnalysis: false,
    positionEpoch: 1,
    activeJobId: 0,
    isSearching: false,
    searchResult: null,
    searchResultEpoch: 0,
    lastMoveWasDragged: false,
  };
}

function invalidatePositionState(state: SolverCoreState): Pick<
  SolverCoreState,
  | 'chainState'
  | 'pvPreviewIndex'
  | 'candidatePreviewMove'
  | 'peekOpponentAnalysis'
  | 'positionEpoch'
  | 'activeJobId'
  | 'isSearching'
  | 'searchResult'
  | 'searchResultEpoch'
> {
  return {
    chainState: null,
    pvPreviewIndex: null,
    candidatePreviewMove: null,
    peekOpponentAnalysis: false,
    positionEpoch: state.positionEpoch + 1,
    activeJobId: 0,
    isSearching: false,
    searchResult: null,
    searchResultEpoch: 0,
  };
}

export function sanitizeRuleConfig(rule: RuleConfig): RuleConfig {
  const size = rule.boardSize === 10 ? 10 : 8;
  let startingRows = rule.startingRows;
  if (rule.orthogonal) {
    startingRows = 2;
  } else if (size === 8 && startingRows > 3) {
    startingRows = 3;
  } else if (size === 10 && startingRows < 2) {
    startingRows = 4;
  }
  return {
    ...rule,
    boardSize: size,
    startingRows,
    kingFlyingFirstCapture: canKingFlyFirstCapture(rule),
    kingFlyingChainCapture: canKingFlyChainCapture(rule),
  };
}

export function solverReducer(
  state: SolverCoreState,
  action: SolverAction
): SolverCoreState {
  switch (action.type) {
    case 'SWITCH_PRESET': {
      const nextRule = sanitizeRuleConfig(getRulePreset(action.presetId));
      const fresh = createInitialBoard(nextRule);
      const nextSide = nextRule.firstMoveColor;
      return {
        ...state,
        ...invalidatePositionState(state),
        rule: nextRule,
        board: fresh,
        turn: nextSide,
        mySide: nextSide,
        flipped: nextSide === 'black',
        isSetupMode: false,
        editorTool: 'move',
        lastMoveWasDragged: false,
        history: [
          {
            board: cloneBoard(fresh),
            turn: nextSide,
            move: null,
            notation: '',
          },
        ],
        historyIdx: 0,
      };
    }

    case 'APPLY_CUSTOM_RULES': {
      const sanitized = sanitizeRuleConfig(action.rule);
      const dimensionOrLayoutChanged =
        sanitized.boardSize !== state.rule.boardSize ||
        sanitized.orthogonal !== state.rule.orthogonal ||
        state.board.length !== sanitized.boardSize * sanitized.boardSize;

      if (dimensionOrLayoutChanged) {
        const fresh = createInitialBoard(sanitized);
        return {
          ...state,
          ...invalidatePositionState(state),
          rule: sanitized,
          board: fresh,
          turn: sanitized.firstMoveColor,
          lastMoveWasDragged: false,
          history: [
            {
              board: cloneBoard(fresh),
              turn: sanitized.firstMoveColor,
              move: null,
              notation: '',
            },
          ],
          historyIdx: 0,
        };
      }

      return {
        ...state,
        ...invalidatePositionState(state),
        rule: sanitized,
      };
    }

    case 'TOGGLE_FORCED_CAPTURE': {
      return {
        ...state,
        ...invalidatePositionState(state),
        rule: {
          ...state.rule,
          forcedCapture: !state.rule.forcedCapture,
        },
      };
    }

    case 'SET_MY_SIDE': {
      if (state.mySide === action.side) return state;
      return {
        ...state,
        ...invalidatePositionState(state),
        mySide: action.side,
        flipped: action.side === 'black',
      };
    }

    case 'SET_CHAIN_STATE': {
      if (state.isSetupMode || state.pvPreviewIndex !== null) return state;
      return {
        ...state,
        chainState: action.chainState,
      };
    }

    case 'EXECUTE_MOVE': {
      if (state.isSetupMode || state.pvPreviewIndex !== null) return state;
      const expectedLen = state.rule.boardSize * state.rule.boardSize;
      if (
        action.move.from < 0 ||
        action.move.from >= expectedLen ||
        action.move.to < 0 ||
        action.move.to >= expectedLen
      ) {
        return state;
      }

      const nextBoard = applyMove(state.board, action.move);
      const nextTurn = oppositeColor(state.turn);
      const notation = formatMoveNotation(action.move, state.rule.boardSize);
      const sliced = state.history.slice(0, state.historyIdx + 1);
      const nextHistory: HistoryEntry[] = [
        ...sliced,
        {
          board: cloneBoard(nextBoard),
          turn: nextTurn,
          move: action.move,
          notation,
        },
      ];

      return {
        ...state,
        ...invalidatePositionState(state),
        board: nextBoard,
        turn: nextTurn,
        history: nextHistory,
        historyIdx: nextHistory.length - 1,
        lastMoveWasDragged: Boolean(action.wasDragged),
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
        editorTool: nextSetup ? 'red_man' : 'move',
      };
    }

    case 'SET_EDITOR_TOOL': {
      const nextSetup = action.tool !== 'move';
      return {
        ...state,
        chainState: null,
        pvPreviewIndex: null,
        candidatePreviewMove: null,
        isSetupMode: nextSetup,
        editorTool: action.tool,
      };
    }

    case 'APPLY_SETUP_BOARD': {
      const expectedLen = state.rule.boardSize * state.rule.boardSize;
      if (action.board.length !== expectedLen) return state;
      const nextBoard = cloneBoard(action.board);

      if (!action.recordHistory) {
        return {
          ...state,
          ...invalidatePositionState(state),
          board: nextBoard,
          lastMoveWasDragged: true,
        };
      }

      const sliced = state.history.slice(0, state.historyIdx + 1);
      const nextHistory: HistoryEntry[] = [
        ...sliced,
        {
          board: cloneBoard(nextBoard),
          turn: state.turn,
          move: null,
          notation: action.label ?? 'Setup',
        },
      ];

      return {
        ...state,
        ...invalidatePositionState(state),
        board: nextBoard,
        history: nextHistory,
        historyIdx: nextHistory.length - 1,
        lastMoveWasDragged: true,
      };
    }

    case 'SET_TURN': {
      if (state.turn === action.turn) return state;
      const sliced = state.history.slice(0, state.historyIdx + 1);
      const nextHistory: HistoryEntry[] = [
        ...sliced,
        {
          board: cloneBoard(state.board),
          turn: action.turn,
          move: null,
          notation: action.turn === 'red' ? 'Turn: Red' : 'Turn: Black',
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
      const empty = new Int8Array(state.rule.boardSize * state.rule.boardSize);
      const sliced = state.history.slice(0, state.historyIdx + 1);
      const nextHistory: HistoryEntry[] = [
        ...sliced,
        {
          board: cloneBoard(empty),
          turn: state.turn,
          move: null,
          notation: 'Clear',
        },
      ];
      return {
        ...state,
        ...invalidatePositionState(state),
        board: empty,
        isSetupMode: true,
        editorTool: state.editorTool === 'move' ? 'red_man' : state.editorTool,
        history: nextHistory,
        historyIdx: nextHistory.length - 1,
        lastMoveWasDragged: true,
      };
    }

    case 'RESET_BOARD': {
      const fresh = createInitialBoard(state.rule);
      return {
        ...state,
        ...invalidatePositionState(state),
        board: fresh,
        turn: state.rule.firstMoveColor,
        lastMoveWasDragged: true,
        history: [
          {
            board: cloneBoard(fresh),
            turn: state.rule.firstMoveColor,
            move: null,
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
      return {
        ...state,
        ...invalidatePositionState(state),
        board: cloneBoard(entry.board),
        turn: entry.turn,
        historyIdx: nextIdx,
        lastMoveWasDragged: false,
      };
    }

    case 'REDO': {
      if (state.historyIdx >= state.history.length - 1) return state;
      const nextIdx = state.historyIdx + 1;
      const entry = state.history[nextIdx];
      return {
        ...state,
        ...invalidatePositionState(state),
        board: cloneBoard(entry.board),
        turn: entry.turn,
        historyIdx: nextIdx,
        lastMoveWasDragged: false,
      };
    }

    case 'JUMP_HISTORY': {
      if (action.index < 0 || action.index >= state.history.length) return state;
      if (action.index === state.historyIdx && state.pvPreviewIndex === null) {
        return state;
      }
      const entry = state.history[action.index];
      return {
        ...state,
        ...invalidatePositionState(state),
        board: cloneBoard(entry.board),
        turn: entry.turn,
        historyIdx: action.index,
        lastMoveWasDragged: true,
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
        chainState: null,
        candidatePreviewMove: null,
        pvPreviewIndex: action.index,
      };
    }

    case 'SET_CANDIDATE_PREVIEW': {
      if (state.pvPreviewIndex !== null) return state;
      return {
        ...state,
        candidatePreviewMove: action.move,
      };
    }

    case 'ENABLE_OPPONENT_PEEK': {
      return {
        ...state,
        chainState: null,
        pvPreviewIndex: null,
        peekOpponentAnalysis: true,
      };
    }

    case 'RESTORE_SHARED_STATE': {
      const sanitized = sanitizeRuleConfig(action.rule);
      const expectedLen = sanitized.boardSize * sanitized.boardSize;
      const safeBoard =
        action.board.length === expectedLen
          ? cloneBoard(action.board)
          : createInitialBoard(sanitized);

      return {
        ...state,
        ...invalidatePositionState(state),
        rule: sanitized,
        board: safeBoard,
        turn: action.turn,
        mySide: action.turn,
        flipped: action.turn === 'black',
        isSetupMode: false,
        editorTool: 'move',
        lastMoveWasDragged: true,
        history: [
          {
            board: cloneBoard(safeBoard),
            turn: action.turn,
            move: null,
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

export function getEffectiveSearchResult(
  state: SolverCoreState
): SearchResult | null {
  if (!state.searchResult) return null;
  if (state.searchResultEpoch !== state.positionEpoch) return null;
  if (state.isSetupMode) return null;
  if (state.turn !== state.mySide && !state.peekOpponentAnalysis) return null;
  return state.searchResult;
}

export function shouldAutoRunSolver(
  state: SolverCoreState,
  autoSolve: boolean
): boolean {
  if (!autoSolve) return false;
  if (state.isSetupMode) return false;
  if (isMidChainCapture(state.chainState)) return false;
  if (state.pvPreviewIndex !== null) return false;
  if (state.turn !== state.mySide && !state.peekOpponentAnalysis) return false;
  return true;
}

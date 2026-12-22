import { searchBestMove } from '../engine/search';
import { Color, RuleConfig, SearchResult } from '../engine/types';

export interface WorkerRequest {
  type: 'search';
  jobId: number;
  board: number[];
  turn: Color;
  ruleConfig: RuleConfig;
  maxTimeMs?: number;
  maxDepth?: number;
}

export interface WorkerResponse {
  type: 'progress' | 'result' | 'error';
  jobId: number;
  result?: SearchResult;
  error?: string;
}

let latestJobId = 0;

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const data = event.data;
  if (!data || data.type !== 'search' || typeof data.jobId !== 'number') return;

  const jobId = data.jobId;
  latestJobId = Math.max(latestJobId, jobId);

  try {
    const expectedLen = data.ruleConfig.boardSize * data.ruleConfig.boardSize;
    if (!Array.isArray(data.board) || data.board.length !== expectedLen) {
      throw new Error(`Invalid board dimension for ${data.ruleConfig.boardSize}x${data.ruleConfig.boardSize}`);
    }

    const board = Int8Array.from(data.board);
    const result = searchBestMove(board, data.turn, data.ruleConfig, {
      maxTimeMs: data.maxTimeMs ?? 3000,
      maxDepth: data.maxDepth ?? 16,
      shouldStop: () => jobId !== latestJobId,
      onProgress: (progress) => {
        if (jobId !== latestJobId) return;
        const msg: WorkerResponse = {
          type: 'progress',
          jobId,
          result: progress,
        };
        self.postMessage(msg);
      },
    });

    if (jobId !== latestJobId) return;

    const doneMsg: WorkerResponse = {
      type: 'result',
      jobId,
      result,
    };
    self.postMessage(doneMsg);
  } catch (err) {
    const errMsg: WorkerResponse = {
      type: 'error',
      jobId,
      error: err instanceof Error ? err.message : 'Engine error',
    };
    self.postMessage(errMsg);
  }
};

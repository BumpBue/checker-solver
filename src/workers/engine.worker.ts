import { searchBestMove } from '../engine/search';
import { Color, RuleConfig, SearchResult } from '../engine/types';

export interface WorkerRequest {
  type: 'search';
  id: number;
  board: number[];
  turn: Color;
  ruleConfig: RuleConfig;
  maxTimeMs?: number;
  maxDepth?: number;
}

export interface WorkerResponse {
  type: 'progress' | 'result' | 'error';
  id: number;
  result?: SearchResult;
  error?: string;
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const data = event.data;
  if (!data || data.type !== 'search') return;

  try {
    const board = Int8Array.from(data.board);
    const result = searchBestMove(board, data.turn, data.ruleConfig, {
      maxTimeMs: data.maxTimeMs ?? 3000,
      maxDepth: data.maxDepth ?? 16,
      onProgress: (progress) => {
        const msg: WorkerResponse = {
          type: 'progress',
          id: data.id,
          result: progress,
        };
        self.postMessage(msg);
      },
    });

    const doneMsg: WorkerResponse = {
      type: 'result',
      id: data.id,
      result,
    };
    self.postMessage(doneMsg);
  } catch (err) {
    const errMsg: WorkerResponse = {
      type: 'error',
      id: data.id,
      error: err instanceof Error ? err.message : 'Engine error',
    };
    self.postMessage(errMsg);
  }
};

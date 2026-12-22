import { searchOthello } from '../engine/othello/search';
import {
  OthelloBitboard,
  OthelloColor,
  OthelloPreset,
  OthelloSearchResult,
} from '../engine/othello/types';

export interface OthelloWorkerRequest {
  type: 'search';
  jobId: number;
  board: OthelloBitboard;
  turn: OthelloColor;
  preset: OthelloPreset;
  maxTimeMs?: number;
  maxDepth?: number;
  exactEndgameEmpty?: number;
}

export interface OthelloWorkerResponse {
  type: 'progress' | 'result' | 'error';
  jobId: number;
  result?: OthelloSearchResult;
  error?: string;
}

let latestJobId = 0;

self.onmessage = (event: MessageEvent<OthelloWorkerRequest>) => {
  const data = event.data;
  if (!data || data.type !== 'search' || typeof data.jobId !== 'number') return;

  const jobId = data.jobId;
  latestJobId = Math.max(latestJobId, jobId);

  try {
    const bb: OthelloBitboard = {
      blackLo: (data.board.blackLo >>> 0),
      blackHi: (data.board.blackHi >>> 0),
      whiteLo: (data.board.whiteLo >>> 0),
      whiteHi: (data.board.whiteHi >>> 0),
    };

    const result = searchOthello(bb, data.turn, {
      preset: data.preset,
      maxTimeMs: data.maxTimeMs,
      maxDepth: data.maxDepth,
      exactEndgameEmpty: data.exactEndgameEmpty,
      jobId,
      shouldStop: () => jobId !== latestJobId,
      onProgress: (progress) => {
        if (jobId !== latestJobId) return;
        const msg: OthelloWorkerResponse = {
          type: 'progress',
          jobId,
          result: progress,
        };
        self.postMessage(msg);
      },
    });

    if (jobId !== latestJobId) return;

    const doneMsg: OthelloWorkerResponse = {
      type: 'result',
      jobId,
      result,
    };
    self.postMessage(doneMsg);
  } catch (err) {
    const errMsg: OthelloWorkerResponse = {
      type: 'error',
      jobId,
      error: err instanceof Error ? err.message : 'Othello engine error',
    };
    self.postMessage(errMsg);
  }
};

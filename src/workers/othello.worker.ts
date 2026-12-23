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
    const playableLo =
      typeof data.board.playableLo === 'number' &&
      Number.isFinite(data.board.playableLo)
        ? data.board.playableLo >>> 0
        : 0xffffffff >>> 0;
    const playableHi =
      typeof data.board.playableHi === 'number' &&
      Number.isFinite(data.board.playableHi)
        ? data.board.playableHi >>> 0
        : 0xffffffff >>> 0;

    const bb: OthelloBitboard = {
      blackLo: (data.board.blackLo & playableLo) >>> 0,
      blackHi: (data.board.blackHi & playableHi) >>> 0,
      whiteLo: (data.board.whiteLo & playableLo) >>> 0,
      whiteHi: (data.board.whiteHi & playableHi) >>> 0,
      playableLo,
      playableHi,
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

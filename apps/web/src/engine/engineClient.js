// Engine adapter:
// - Electron Desktop: native Stockfish 19 binary via IPC
// - React Web (Vercel / Browser): Stockfish 19 lite-single WASM Web Worker

import { parseUciInfoLine } from '@shared/uci.js';

export function createEngineClient({ onReady, onInfo, onBestMove, onError }) {
  const isElectron = typeof window !== 'undefined' && Boolean(window.stockfishAPI);

  if (isElectron) {
    window.stockfishAPI.onReady(onReady);
    window.stockfishAPI.onInfo(onInfo);
    if (onBestMove) window.stockfishAPI.onBestMove(onBestMove);
    window.stockfishAPI.onError(onError);

    return {
      isNativeAvailable: true,
      label: 'Stockfish 19',
      analyze: (payload) => window.stockfishAPI.analyze(payload),
      stop: () => window.stockfishAPI.stop(),
    };
  }

  // Browser Web Worker (Stockfish 19 WASM: multi-threaded when crossOriginIsolated, else single-threaded)
  let worker = null;
  let engineReady = false;
  let isSearching = false;
  let activeSearchId = 0;
  let activeFenTurn = 'w';
  let currentMultiPV = 3;
  let currentSkillLevel = 20;
  let pendingRequest = null;

  const supportsThreads =
    typeof SharedArrayBuffer !== 'undefined' && globalThis.crossOriginIsolated === true;
  const workerPath = supportsThreads
    ? './engine/stockfish-19-lite.js'
    : './engine/stockfish-19-lite-single.js';
  const webThreads = supportsThreads
    ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1))
    : 1;

  const sendCmd = (cmd) => {
    if (worker) worker.postMessage(cmd);
  };

  const dispatchSearch = (req) => {
    if (!worker || !engineReady) {
      pendingRequest = req;
      return;
    }
    if (req.multiPV && req.multiPV !== currentMultiPV) {
      currentMultiPV = req.multiPV;
      sendCmd(`setoption name MultiPV value ${currentMultiPV}`);
    }
    if (req.skillLevel !== undefined && req.skillLevel !== currentSkillLevel) {
      currentSkillLevel = Math.max(0, Math.min(20, Number(req.skillLevel)));
      sendCmd(`setoption name Skill Level value ${currentSkillLevel}`);
    }
    activeSearchId = req.searchId;
    const fenParts = req.fen.split(' ');
    activeFenTurn = fenParts[1] === 'b' ? 'b' : 'w';
    isSearching = true;

    sendCmd(`position fen ${req.fen}`);
    const depth = Math.max(1, Math.min(24, Number(req.depth) || 18));
    sendCmd(`go depth ${depth}`);
  };

  try {
    worker = new Worker(workerPath);

    worker.onmessage = (e) => {
      const line = typeof e.data === 'string' ? e.data.trim() : '';
      if (!line) return;

      if (line === 'uciok') {
        if (supportsThreads && webThreads > 1) {
          sendCmd(`setoption name Threads value ${webThreads}`);
        }
        sendCmd(`setoption name MultiPV value ${currentMultiPV}`);
        sendCmd('isready');
        return;
      }

      if (line === 'readyok') {
        engineReady = true;
        onReady({ name: 'Stockfish 19 Web' });
        if (pendingRequest) {
          const req = pendingRequest;
          pendingRequest = null;
          dispatchSearch(req);
        }
        return;
      }

      if (line.startsWith('bestmove')) {
        isSearching = false;
        const bestmove = line.split(/\s+/)[1] || null;
        if (onBestMove) {
          onBestMove({ searchId: activeSearchId, bestmove });
        }
        if (pendingRequest) {
          const req = pendingRequest;
          pendingRequest = null;
          dispatchSearch(req);
        }
        return;
      }

      if (line.startsWith('info ') && isSearching) {
        const parsed = parseUciInfoLine(line, activeFenTurn);
        if (parsed) {
          onInfo({ searchId: activeSearchId, ...parsed });
        }
      }
    };

    worker.onerror = (err) => {
      onError(err.message || 'Web Stockfish worker failed to load');
    };

    sendCmd('uci');
  } catch (err) {
    onError(err.message || 'Web Worker unavailable');
  }

  return {
    isNativeAvailable: false,
    label: supportsThreads ? `Stockfish 19 Web (${webThreads}T)` : 'Stockfish 19 Web',
    analyze: (payload) => {
      const req = {
        fen: payload.fen,
        depth: payload.depth ?? 18,
        multiPV: payload.multiPV ?? 3,
        skillLevel: payload.skillLevel ?? 20,
        searchId: payload.searchId,
      };
      if (!engineReady) {
        pendingRequest = req;
        return Promise.resolve({ queued: true });
      }
      if (isSearching) {
        pendingRequest = req;
        sendCmd('stop');
        return Promise.resolve({ queued: true });
      }
      dispatchSearch(req);
      return Promise.resolve({ started: true });
    },
    stop: () => {
      pendingRequest = null;
      if (isSearching) {
        sendCmd('stop');
      }
      return Promise.resolve({ stopped: true });
    },
  };
}

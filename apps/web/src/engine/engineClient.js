// Engine adapter: uses Electron's native Stockfish 19 IPC when available,
// or falls back cleanly when running as a standalone React web app.

export function createEngineClient({ onReady, onInfo, onError }) {
  const isElectron = typeof window !== 'undefined' && Boolean(window.stockfishAPI);

  if (isElectron) {
    window.stockfishAPI.onReady(onReady);
    window.stockfishAPI.onInfo(onInfo);
    window.stockfishAPI.onError(onError);

    return {
      isNativeAvailable: true,
      label: 'Stockfish 19',
      analyze: (payload) => window.stockfishAPI.analyze(payload),
      stop: () => window.stockfishAPI.stop(),
    };
  }

  // Standalone browser mode
  setTimeout(() => onReady({ name: 'Web Mode' }), 0);
  return {
    isNativeAvailable: false,
    label: 'Web Mode (Desktop for Stockfish 19)',
    analyze: () => Promise.resolve({ webOnly: true }),
    stop: () => Promise.resolve({ stopped: true }),
  };
}

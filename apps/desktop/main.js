const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

let mainWindow = null;
let engineProcess = null;
let engineReady = false;
let isSearching = false;
let activeSearchId = 0;
let activeFenTurn = 'w';
let currentMultiPV = 3;
let currentSkillLevel = 20;
let currentThreads = Math.max(1, Math.min(4, os.cpus().length - 1));
let pendingRequest = null;
let lineBuffer = '';

const STOCKFISH_PATH = app.isPackaged
  ? path.join(process.resourcesPath, 'stockfish', 'stockfish-windows-x86-64-universal.exe')
  : path.join(__dirname, '..', '..', 'stockfish', 'stockfish-windows-x86-64-universal.exe');

function sendUciCommand(cmd) {
  if (engineProcess && engineProcess.stdin.writable) {
    engineProcess.stdin.write(`${cmd}\n`);
  }
}

function startEngine() {
  if (engineProcess) return;

  engineProcess = spawn(STOCKFISH_PATH, [], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  engineProcess.stdout.on('data', (chunk) => {
    lineBuffer += chunk.toString('utf8');
    const lines = lineBuffer.split(/\r?\n/);
    lineBuffer = lines.pop() || '';
    for (const line of lines) {
      handleEngineLine(line.trim());
    }
  });

  engineProcess.stderr.on('data', (data) => {
    const msg = data.toString('utf8').trim();
    if (msg && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('engine:error', msg);
    }
  });

  engineProcess.on('exit', (code) => {
    engineProcess = null;
    engineReady = false;
    isSearching = false;
    if (code !== 0 && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('engine:error', `Stockfish exited with code ${code}`);
    }
  });

  sendUciCommand('uci');
}

function handleEngineLine(line) {
  if (!line) return;

  if (line === 'uciok') {
    sendUciCommand(`setoption name Threads value ${currentThreads}`);
    sendUciCommand('setoption name Hash value 128');
    sendUciCommand(`setoption name MultiPV value ${currentMultiPV}`);
    sendUciCommand('isready');
    return;
  }

  if (line === 'readyok') {
    engineReady = true;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('engine:ready', {
        name: 'Stockfish 19',
        threads: currentThreads,
        multiPV: currentMultiPV,
      });
    }
    if (pendingRequest) {
      const req = pendingRequest;
      pendingRequest = null;
      dispatchSearch(req);
    }
    return;
  }

  if (line.startsWith('bestmove')) {
    isSearching = false;
    const parts = line.split(/\s+/);
    const bestmove = parts[1] || null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('engine:bestmove', {
        searchId: activeSearchId,
        bestmove,
      });
    }
    if (pendingRequest) {
      const req = pendingRequest;
      pendingRequest = null;
      dispatchSearch(req);
    }
    return;
  }

  if (line.startsWith('info ') && isSearching) {
    const parsed = parseInfoLine(line);
    if (parsed && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('engine:info', {
        searchId: activeSearchId,
        ...parsed,
      });
    }
  }
}

function parseInfoLine(line) {
  if (!line.includes(' pv ')) return null;

  const tokens = line.split(/\s+/);
  let depth = null;
  let seldepth = null;
  let multipv = 1;
  let scoreType = null;
  let scoreValue = null;
  let nps = null;
  let pv = [];

  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'depth' && i + 1 < tokens.length) {
      depth = parseInt(tokens[++i], 10);
    } else if (t === 'seldepth' && i + 1 < tokens.length) {
      seldepth = parseInt(tokens[++i], 10);
    } else if (t === 'multipv' && i + 1 < tokens.length) {
      multipv = parseInt(tokens[++i], 10);
    } else if (t === 'nps' && i + 1 < tokens.length) {
      nps = parseInt(tokens[++i], 10);
    } else if (t === 'score' && i + 2 < tokens.length) {
      const kind = tokens[++i];
      const raw = parseInt(tokens[++i], 10);
      if (kind === 'cp' || kind === 'mate') {
        scoreType = kind;
        scoreValue = activeFenTurn === 'b' ? -raw : raw;
      }
    } else if (t === 'pv') {
      pv = tokens.slice(i + 1);
      break;
    }
  }

  if (depth === null || scoreType === null || pv.length === 0) {
    return null;
  }

  return { depth, seldepth, multipv, scoreType, scoreValue, nps, pv };
}

function dispatchSearch(req) {
  if (!engineProcess || !engineReady) {
    pendingRequest = req;
    return;
  }

  if (req.multiPV && req.multiPV !== currentMultiPV) {
    currentMultiPV = req.multiPV;
    sendUciCommand(`setoption name MultiPV value ${currentMultiPV}`);
  }
  if (req.skillLevel !== undefined && req.skillLevel !== currentSkillLevel) {
    currentSkillLevel = Math.max(0, Math.min(20, Number(req.skillLevel)));
    sendUciCommand(`setoption name Skill Level value ${currentSkillLevel}`);
  }

  activeSearchId = req.searchId;
  const fenParts = req.fen.split(' ');
  activeFenTurn = fenParts[1] === 'b' ? 'b' : 'w';
  isSearching = true;

  sendUciCommand(`position fen ${req.fen}`);
  const depth = Math.max(1, Math.min(40, Number(req.depth) || 20));
  sendUciCommand(`go depth ${depth}`);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 920,
    minHeight: 620,
    backgroundColor: '#1f1e1c',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    title: 'Analyze-Chess',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_URL;
  if (devUrl && !app.isPackaged) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'web', 'dist', 'index.html'));
  }
}

ipcMain.handle('engine:analyze', (_event, payload) => {
  const { fen, depth = 20, multiPV = 3, skillLevel = 20, searchId } = payload;
  const req = { fen, depth, multiPV, skillLevel, searchId };

  if (!engineProcess) {
    startEngine();
    pendingRequest = req;
    return { queued: true };
  }

  if (!engineReady) {
    pendingRequest = req;
    return { queued: true };
  }

  if (isSearching) {
    pendingRequest = req;
    sendUciCommand('stop');
    return { queued: true };
  }

  dispatchSearch(req);
  return { started: true };
});

ipcMain.handle('engine:stop', () => {
  pendingRequest = null;
  if (isSearching) {
    sendUciCommand('stop');
  }
  return { stopped: true };
});

ipcMain.handle('engine:set-options', (_event, opts) => {
  if (opts.threads && opts.threads !== currentThreads) {
    currentThreads = Math.max(1, Math.min(16, Number(opts.threads) || 1));
    if (engineProcess && !isSearching) {
      sendUciCommand(`setoption name Threads value ${currentThreads}`);
    }
  }
  if (opts.multiPV && opts.multiPV !== currentMultiPV) {
    currentMultiPV = Math.max(1, Math.min(5, Number(opts.multiPV) || 3));
    if (engineProcess && !isSearching) {
      sendUciCommand(`setoption name MultiPV value ${currentMultiPV}`);
    }
  }
  return { threads: currentThreads, multiPV: currentMultiPV };
});

function getProgressFilePath() {
  return path.join(app.getPath('userData'), 'progress.json');
}

ipcMain.handle('progress:load', async () => {
  try {
    const file = getProgressFilePath();
    if (!fs.existsSync(file)) return {};
    const raw = await fs.promises.readFile(file, 'utf8');
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
});

ipcMain.handle('progress:save', async (_event, data) => {
  try {
    const file = getProgressFilePath();
    await fs.promises.mkdir(path.dirname(file), { recursive: true });
    await fs.promises.writeFile(file, JSON.stringify(data || {}, null, 2), 'utf8');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

app.whenReady().then(() => {
  createWindow();
  startEngine();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  if (engineProcess) {
    try {
      sendUciCommand('quit');
      engineProcess.kill();
    } catch {
      // ignore cleanup errors
    }
    engineProcess = null;
  }
});

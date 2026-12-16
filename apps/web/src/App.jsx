import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { convertPvUciToSan } from '@shared/uci.js';
import {
  detectOpeningForHistory,
  findNextBookMoves,
  parseSanMovesFromPgnText,
  posKeyFromFen,
} from '@shared/openings.js';
import { createEngineClient } from './engine/engineClient.js';
import { playChessSound } from './utils/sounds.js';
import {
  getOpeningKey,
  loadCompletedOpenings,
  saveCompletedOpenings,
} from './storage/progressStorage.js';

const PREFS_KEY = 'analyze_chess_prefs_v1';

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}
import BoardStage from './components/BoardStage.jsx';
import AnalysisPanel from './components/AnalysisPanel.jsx';
import OpeningsPanel from './components/OpeningsPanel.jsx';
import StartMenuModal from './components/StartMenuModal.jsx';

function createInitialHistory() {
  const fresh = new Chess();
  return [{ fen: fresh.fen(), san: null, from: null, to: null }];
}

export default function App() {
  const [orientation, setOrientation] = useState('w');
  const [history, setHistory] = useState(createInitialHistory);
  const [ply, setPly] = useState(0);
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [pendingPromotion, setPendingPromotion] = useState(null);

  const [startMenuVisible, setStartMenuVisible] = useState(true);
  const [activeTab, setActiveTab] = useState('analysis');
  const [openingsTabVisible, setOpeningsTabVisible] = useState(false);

  // User Preferences (theme + sound)
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [boardTheme, setBoardTheme] = useState(initialPrefs.boardTheme || 'icy');
  const [soundEnabled, setSoundEnabled] = useState(
    initialPrefs.soundEnabled !== undefined ? initialPrefs.soundEnabled : true
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ boardTheme, soundEnabled })
      );
    } catch {
      // ignore
    }
  }, [boardTheme, soundEnabled]);

  // Engine state
  const [analysisEnabled, setAnalysisEnabled] = useState(true);
  const [showArrows, setShowArrows] = useState(true);
  const [targetDepth, setTargetDepth] = useState(20);
  const [multiPV, setMultiPV] = useState(3);
  const [currentDepth, setCurrentDepth] = useState(0);
  const [pvLines, setPvLines] = useState(() => new Map());
  const [hoveredPvMove, setHoveredPvMove] = useState(null);
  const [engineError, setEngineError] = useState(null);
  const [engineLabel, setEngineLabel] = useState('Stockfish 19');

  // Openings & Practice state
  const [ecoLoaded, setEcoLoaded] = useState(false);
  const [ecoError, setEcoError] = useState(null);
  const [ecoByPos, setEcoByPos] = useState(() => new Map());
  const [allOpenings, setAllOpenings] = useState([]);
  const [practice, setPractice] = useState(null);
  const [practiceFeedback, setPracticeFeedback] = useState('');
  const [practiceError, setPracticeError] = useState(false);
  const [completedOpenings, setCompletedOpenings] = useState({});

  const engineRef = useRef(null);
  const searchIdRef = useRef(0);
  const historyRef = useRef(history);
  const plyRef = useRef(ply);
  const analysisEnabledRef = useRef(analysisEnabled);
  const practiceRef = useRef(practice);
  const orientationRef = useRef(orientation);

  historyRef.current = history;
  plyRef.current = ply;
  analysisEnabledRef.current = analysisEnabled;
  practiceRef.current = practice;
  orientationRef.current = orientation;

  const currentNode = history[ply];
  const chess = useMemo(() => new Chess(currentNode.fen), [currentNode.fen]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare) return [];
    return chess.moves({ square: selectedSquare, verbose: true });
  }, [chess, selectedSquare]);

  // Trigger Stockfish analysis
  const triggerAnalysis = useCallback(
    (fenOverride) => {
      const targetFen = fenOverride || historyRef.current[plyRef.current].fen;
      const c = new Chess(targetFen);
      searchIdRef.current += 1;
      const sid = searchIdRef.current;

      setCurrentDepth(0);
      setPvLines(new Map());
      setHoveredPvMove(null);

      if (!engineRef.current) return;

      if (!analysisEnabledRef.current) {
        engineRef.current.stop();
        return;
      }

      if (c.isGameOver()) {
        if (c.isCheckmate()) {
          const mateWinner = c.turn() === 'w' ? -1 : 1;
          setPvLines(
            new Map([
              [
                1,
                {
                  depth: 0,
                  scoreType: 'mate',
                  scoreValue: mateWinner,
                  pvSan: 'Checkmate',
                  firstMove: null,
                },
              ],
            ])
          );
        }
        engineRef.current.stop();
        return;
      }

      engineRef.current.analyze({
        fen: targetFen,
        depth: targetDepth,
        multiPV,
        searchId: sid,
      });
    },
    [targetDepth, multiPV]
  );

  // Initialize Engine Client
  useEffect(() => {
    const client = createEngineClient({
      onReady: () => {
        triggerAnalysis();
      },
      onInfo: (data) => {
        if (data.searchId !== searchIdRef.current || !analysisEnabledRef.current) return;
        const activeFen = historyRef.current[plyRef.current].fen;
        const { text, firstMove } = convertPvUciToSan(Chess, activeFen, data.pv);
        if (!text) return;

        setCurrentDepth((prev) => Math.max(prev, data.depth));
        setPvLines((prev) => {
          const next = new Map(prev);
          next.set(data.multipv, {
            depth: data.depth,
            scoreType: data.scoreType,
            scoreValue: data.scoreValue,
            pvSan: text,
            firstMove,
          });
          return next;
        });
      },
      onError: (msg) => setEngineError(msg),
    });

    engineRef.current = client;
    setEngineLabel(client.label);
  }, [triggerAnalysis]);

  // Re-run analysis when position or settings change
  useEffect(() => {
    triggerAnalysis(currentNode.fen);
  }, [currentNode.fen, analysisEnabled, targetDepth, multiPV, triggerAnalysis]);

  // Load ECO database
  useEffect(() => {
    let cancelled = false;
    const volumes = ['A', 'B', 'C', 'D', 'E'];

    Promise.all(
      volumes.map((v) => fetch(`./openings/eco${v}.json`).then((r) => r.json()))
    )
      .then((results) => {
        if (cancelled) return;
        const posMap = new Map();
        const list = [];

        for (let i = 0; i < volumes.length; i++) {
          const vol = volumes[i];
          const data = results[i];
          for (const [fen, entry] of Object.entries(data)) {
            const key = posKeyFromFen(fen);
            const item = {
              name: entry.name || 'Unnamed Opening',
              moves: entry.moves || '',
              volume: vol,
            };
            if (!posMap.has(key)) {
              posMap.set(key, item);
            }
            list.push({
              ...item,
              searchText: `${item.name} ${item.moves}`.toLowerCase(),
            });
          }
        }

        list.sort((a, b) => {
          if (a.moves.length !== b.moves.length) return a.moves.length - b.moves.length;
          return a.name.localeCompare(b.name);
        });

        setEcoByPos(posMap);
        setAllOpenings(list);
        setEcoLoaded(true);
      })
      .catch((err) => {
        if (!cancelled) setEcoError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Load saved completed openings
  useEffect(() => {
    let cancelled = false;
    loadCompletedOpenings().then((data) => {
      if (!cancelled && data) {
        setCompletedOpenings(data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const resetGame = useCallback((nextOrientation = orientationRef.current) => {
    setOrientation(nextOrientation);
    setHistory(createInitialHistory());
    setPly(0);
    setSelectedSquare(null);
    setPendingPromotion(null);
    setPractice(null);
    setPracticeFeedback('');
    setPracticeError(false);
  }, []);

  const jumpToPly = useCallback(
    (targetPly) => {
      const clamped = Math.max(0, Math.min(history.length - 1, targetPly));
      if (clamped === ply) return;
      setPly(clamped);
      setSelectedSquare(null);
    },
    [history.length, ply]
  );

  const executeMove = useCallback(
    (fromSq, toSq, promotion = undefined, isPracticeAuto = false) => {
      const curHistory = historyRef.current;
      const curPly = plyRef.current;
      const c = new Chess(curHistory[curPly].fen);

      let moveObj = null;
      try {
        moveObj = c.move({ from: fromSq, to: toSq, promotion });
      } catch {
        return false;
      }
      if (!moveObj) return false;

      // Practice validation
      const p = practiceRef.current;
      if (p && !isPracticeAuto && p.index < p.sanMoves.length) {
        const expectedSan = p.sanMoves[p.index];
        if (moveObj.san !== expectedSan) {
          setPracticeFeedback(
            `Not quite — expected ${expectedSan} (click Hint for help)`
          );
          setPracticeError(true);
          setSelectedSquare(null);
          return false;
        }
        const nextIdx = p.index + 1;
        setPractice({ ...p, index: nextIdx, hintMove: null });
        setPracticeError(false);
      }

      const nextNode = curHistory[curPly + 1];
      if (
        nextNode &&
        nextNode.from === moveObj.from &&
        nextNode.to === moveObj.to &&
        nextNode.san === moveObj.san
      ) {
        setPly(curPly + 1);
      } else {
        const nextHistory = curHistory.slice(0, curPly + 1);
        nextHistory.push({
          fen: c.fen(),
          san: moveObj.san,
          from: moveObj.from,
          to: moveObj.to,
        });
        setHistory(nextHistory);
        setPly(nextHistory.length - 1);
      }

      if (c.inCheck()) {
        playChessSound('check', soundEnabled);
      } else if (moveObj.promotion) {
        playChessSound('promote', soundEnabled);
      } else if (moveObj.flags.includes('k') || moveObj.flags.includes('q')) {
        playChessSound('castle', soundEnabled);
      } else if (moveObj.captured) {
        playChessSound('capture', soundEnabled);
      } else {
        playChessSound('move', soundEnabled);
      }

      setSelectedSquare(null);
      return true;
    },
    [soundEnabled]
  );

  // Auto-play opponent's book move in Practice Mode
  useEffect(() => {
    if (!practice) return;
    if (practice.index >= practice.sanMoves.length) {
      setPracticeFeedback('Opening complete! Saved to your progress.');
      setPracticeError(false);

      const key = getOpeningKey(practice.opening);
      setCompletedOpenings((prev) => {
        if (prev[key]?.side === orientation) return prev;
        const next = {
          ...prev,
          [key]: {
            completedAt: new Date().toISOString(),
            side: orientation,
          },
        };
        saveCompletedOpenings(next);
        return next;
      });
      return;
    }

    if (chess.turn() !== orientation) {
      setPracticeFeedback('Opponent is playing book move...');
      setPracticeError(false);
      const nextSan = practice.sanMoves[practice.index];
      const timer = setTimeout(() => {
        const c = new Chess(historyRef.current[plyRef.current].fen);
        let moveObj;
        try {
          moveObj = c.move(nextSan);
        } catch {
          return;
        }
        if (!moveObj) return;
        setPractice((prev) =>
          prev ? { ...prev, index: prev.index + 1, hintMove: null } : null
        );
        executeMove(moveObj.from, moveObj.to, moveObj.promotion, true);
      }, 320);
      return () => clearTimeout(timer);
    } else {
      setPracticeFeedback(
        `Your turn (${orientation === 'w' ? 'White' : 'Black'}) — play move ${
          practice.index + 1
        }/${practice.sanMoves.length}`
      );
      setPracticeError(false);
    }
  }, [practice, chess, orientation, executeMove]);

  const tryMove = useCallback(
    (fromSq, toSq) => {
      const candidates = chess
        .moves({ square: fromSq, verbose: true })
        .filter((m) => m.to === toSq);
      if (candidates.length === 0) return false;

      if (candidates.some((m) => m.promotion)) {
        setPendingPromotion({ from: fromSq, to: toSq, color: chess.turn() });
        return true;
      }
      return executeMove(fromSq, toSq);
    },
    [chess, executeMove]
  );

  const handleSelectSquare = useCallback(
    (sqName) => {
      if (!sqName) {
        setSelectedSquare(null);
        return;
      }

      if (selectedSquare && legalTargets.some((m) => m.to === sqName)) {
        tryMove(selectedSquare, sqName);
        return;
      }

      const piece = chess.get(sqName);
      if (piece && piece.color === chess.turn()) {
        setSelectedSquare((prev) => (prev === sqName ? null : sqName));
      } else {
        setSelectedSquare(null);
      }
    },
    [chess, selectedSquare, legalTargets, tryMove]
  );

  const handleResolvePromotion = (pieceChar) => {
    if (!pendingPromotion) return;
    const { from, to } = pendingPromotion;
    setPendingPromotion(null);
    executeMove(from, to, pieceChar);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft') jumpToPly(ply - 1);
      else if (e.key === 'ArrowRight') jumpToPly(ply + 1);
      else if (e.key === 'Home') jumpToPly(0);
      else if (e.key === 'End') jumpToPly(history.length - 1);
      else if (e.key.toLowerCase() === 'f') {
        setOrientation((o) => (o === 'w' ? 'b' : 'w'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [jumpToPly, ply, history.length]);

  const loadOpening = (opening) => {
    const sanMoves = parseSanMovesFromPgnText(opening.moves);
    const c = new Chess();
    const nextHistory = [{ fen: c.fen(), san: null, from: null, to: null }];

    for (const san of sanMoves) {
      let moveObj;
      try {
        moveObj = c.move(san);
      } catch {
        break;
      }
      if (!moveObj) break;
      nextHistory.push({
        fen: c.fen(),
        san: moveObj.san,
        from: moveObj.from,
        to: moveObj.to,
      });
    }

    setPractice(null);
    setHistory(nextHistory);
    setPly(nextHistory.length - 1);
    setSelectedSquare(null);
  };

  const startPractice = (opening) => {
    const sanMoves = parseSanMovesFromPgnText(opening.moves);
    if (sanMoves.length === 0) return;

    setHistory(createInitialHistory());
    setPly(0);
    setSelectedSquare(null);
    setPractice({ opening, sanMoves, index: 0, hintMove: null });
  };

  const handlePracticeHint = () => {
    if (!practice || practice.index >= practice.sanMoves.length) return;
    const c = new Chess(currentNode.fen);
    const nextSan = practice.sanMoves[practice.index];
    try {
      const moveObj = c.move(nextSan);
      if (moveObj) {
        setPractice({
          ...practice,
          hintMove: { from: moveObj.from, to: moveObj.to },
        });
        setPracticeFeedback(`Hint: play ${nextSan}`);
        setPracticeError(false);
      }
    } catch {
      // ignore
    }
  };

  // Derived position status & opening
  let positionStatus = `Move ${Math.ceil(ply / 2)}`;
  if (chess.isCheckmate()) {
    positionStatus = `Checkmate — ${chess.turn() === 'w' ? 'Black' : 'White'} wins`;
  } else if (chess.isStalemate()) {
    positionStatus = 'Stalemate — Draw';
  } else if (chess.isThreefoldRepetition()) {
    positionStatus = 'Threefold Repetition — Draw';
  } else if (chess.isInsufficientMaterial()) {
    positionStatus = 'Insufficient Material — Draw';
  } else if (chess.isDraw()) {
    positionStatus = 'Draw';
  } else if (chess.inCheck()) {
    positionStatus = 'Check!';
  } else if (ply === 0) {
    positionStatus = 'Starting Position';
  }

  const detectedOpening = useMemo(
    () => (ecoLoaded ? detectOpeningForHistory(ecoByPos, history, ply) : null),
    [ecoLoaded, ecoByPos, history, ply]
  );

  const bookMoves = useMemo(
    () => (ecoLoaded ? findNextBookMoves(Chess, currentNode.fen, ecoByPos) : []),
    [ecoLoaded, currentNode.fen, ecoByPos]
  );

  let engineStatusText = `depth=${currentDepth} | ${engineLabel}`;
  if (engineError) engineStatusText = `Engine error: ${engineError}`;
  else if (!analysisEnabled) engineStatusText = `Paused | ${engineLabel}`;
  else if (chess.isGameOver()) engineStatusText = `Game Over | ${engineLabel}`;

  return (
    <div className="app-shell" data-theme={boardTheme}>
      <BoardStage
        chess={chess}
        orientation={orientation}
        lastMove={currentNode}
        selectedSquare={selectedSquare}
        legalTargets={legalTargets}
        onSelectSquare={handleSelectSquare}
        onTryMove={tryMove}
        topLine={pvLines.get(1)}
        hoveredPvMove={hoveredPvMove}
        hintMove={practice?.hintMove || null}
        analysisEnabled={analysisEnabled}
        showArrows={showArrows}
        isPracticing={Boolean(practice)}
        pendingPromotion={pendingPromotion}
        onResolvePromotion={handleResolvePromotion}
      />

      <aside className="analysis-panel">
        <header className="panel-header">
          <div className="panel-tabs">
            <button
              className={`tab-btn ${activeTab === 'analysis' ? 'active' : ''}`}
              onClick={() => setActiveTab('analysis')}
            >
              <img className="app-logo" src="./assets/logo.svg" alt="" /> Analysis
            </button>
            {openingsTabVisible && (
              <button
                className={`tab-btn ${activeTab === 'openings' ? 'active' : ''}`}
                onClick={() => setActiveTab('openings')}
              >
                <span>&#128214;</span> Openings
              </button>
            )}
          </div>

          <div className="header-actions">
            <div className="side-toggle" title="Choose which side is at the bottom">
              <button
                className={`side-btn ${orientation === 'w' ? 'active' : ''}`}
                onClick={() => setOrientation('w')}
              >
                White
              </button>
              <button
                className={`side-btn ${orientation === 'b' ? 'active' : ''}`}
                onClick={() => setOrientation('b')}
              >
                Black
              </button>
            </div>
            <button
              className="action-btn"
              title="Reset to starting position"
              onClick={() => resetGame(orientation)}
            >
              New
            </button>
            <button
              className="action-btn"
              title="Open starting menu"
              onClick={() => setStartMenuVisible(true)}
            >
              Menu
            </button>
          </div>
        </header>

        <section className="position-banner">
          <div className="position-left">
            <span>{positionStatus}</span>
            {detectedOpening && (
              <span className="opening-badge">{detectedOpening.name}</span>
            )}
          </div>
          <span className="turn-pill">
            {chess.turn() === 'w' ? 'White to move' : 'Black to move'}
          </span>
        </section>

        <AnalysisPanel
          active={activeTab === 'analysis'}
          analysisEnabled={analysisEnabled}
          onToggleAnalysis={setAnalysisEnabled}
          engineStatusText={engineStatusText}
          targetDepth={targetDepth}
          onChangeDepth={setTargetDepth}
          multiPV={multiPV}
          onChangeMultiPV={setMultiPV}
          showArrows={showArrows}
          onToggleArrows={setShowArrows}
          boardTheme={boardTheme}
          onChangeBoardTheme={setBoardTheme}
          soundEnabled={soundEnabled}
          onToggleSound={setSoundEnabled}
          pvLines={pvLines}
          onHoverPvMove={setHoveredPvMove}
          onPlayMove={(f, t, p) => executeMove(f, t, p)}
          history={history}
          ply={ply}
          onJumpToPly={jumpToPly}
          isGameOver={chess.isGameOver()}
          isCheckmate={chess.isCheckmate()}
          isDraw={chess.isDraw()}
        />

        <OpeningsPanel
          active={activeTab === 'openings'}
          ply={ply}
          ecoLoaded={ecoLoaded}
          ecoError={ecoError}
          bookMoves={bookMoves}
          allOpenings={allOpenings}
          onPlayBookMove={(m) => executeMove(m.from, m.to, m.promotion)}
          onLoadOpening={loadOpening}
          onStartPractice={startPractice}
          practice={practice}
          practiceFeedback={practiceFeedback}
          practiceError={practiceError}
          completedOpenings={completedOpenings}
          onPracticeHint={handlePracticeHint}
          onPracticeRestart={() => practice && startPractice(practice.opening)}
          onPracticeExit={() => resetGame(orientation)}
        />

        <footer className="nav-bar">
          <button
            className="nav-btn"
            disabled={ply === 0}
            title="First move (Home)"
            onClick={() => jumpToPly(0)}
          >
            |&lt;
          </button>
          <button
            className="nav-btn"
            disabled={ply === 0}
            title="Previous move (Left Arrow)"
            onClick={() => jumpToPly(ply - 1)}
          >
            &lt;
          </button>
          <button
            className="nav-btn"
            disabled={ply >= history.length - 1}
            title="Next move (Right Arrow)"
            onClick={() => jumpToPly(ply + 1)}
          >
            &gt;
          </button>
          <button
            className="nav-btn"
            disabled={ply >= history.length - 1}
            title="Last move (End)"
            onClick={() => jumpToPly(history.length - 1)}
          >
            &gt;|
          </button>
          <button
            className="nav-btn nav-flip"
            title="Flip board (F)"
            onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
          >
            &#8645;
          </button>
        </footer>
      </aside>

      <StartMenuModal
        visible={startMenuVisible}
        orientation={orientation}
        onSelectSide={setOrientation}
        onStartAnalyze={() => {
          setStartMenuVisible(false);
          setOpeningsTabVisible(false);
          setActiveTab('analysis');
          resetGame(orientation);
        }}
        onStartOpenings={() => {
          setStartMenuVisible(false);
          setOpeningsTabVisible(true);
          setActiveTab('openings');
          resetGame(orientation);
        }}
      />
    </div>
  );
}

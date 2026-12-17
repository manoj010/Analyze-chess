import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { convertPvUciToSan } from '@shared/uci.js';
import {
  detectOpeningForHistory,
  findNextBookMoves,
  parseSanMovesFromPgnText,
  posKeyFromFen,
} from '@shared/openings.js';
import { POPULAR_OPENINGS } from '@shared/popularOpenings.js';
import {
  addMoveToTree,
  createRootTree,
  getLastMainNodeId,
  getMainlinePath,
  getNextMainNodeId,
  getPathToNode,
  serializeTreeToPgn,
} from '@shared/moveTree.js';
import { createEngineClient } from './engine/engineClient.js';
import { playChessSound } from './utils/sounds.js';
import {
  getOpeningKey,
  loadCompletedOpenings,
  saveCompletedOpenings,
} from './storage/progressStorage.js';
import BoardStage from './components/BoardStage.jsx';
import AnalysisPanel from './components/AnalysisPanel.jsx';
import OpeningsPanel from './components/OpeningsPanel.jsx';
import StartMenuModal from './components/StartMenuModal.jsx';
import ImportExportModal from './components/ImportExportModal.jsx';
import BoardEditorModal from './components/BoardEditorModal.jsx';

const PREFS_KEY = 'analyze_chess_prefs_v1';

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function createInitialTree(startFen) {
  const fresh = startFen ? new Chess(startFen) : new Chess();
  return createRootTree(fresh.fen());
}

const DEFAULT_START_FEN = new Chess().fen();

function scoreToWhiteCp(scoreType, scoreValue) {
  if (scoreType === 'mate') {
    return scoreValue > 0 ? 1500 : -1500;
  }
  return scoreValue;
}

function classifyMoveLoss(cpLoss) {
  if (cpLoss <= 15) return 'Best';
  if (cpLoss <= 50) return 'Good';
  if (cpLoss <= 120) return 'Inaccuracy';
  if (cpLoss <= 250) return 'Mistake';
  return 'Blunder';
}

function accuracyFromAvgLoss(losses) {
  if (losses.length === 0) return 100;
  const avg = losses.reduce((a, b) => a + b, 0) / losses.length;
  return Math.max(0, Math.min(100, Math.round(103.1668 * Math.exp(-0.006 * avg))));
}

export default function App() {
  const [orientation, setOrientation] = useState('w');
  const [tree, setTree] = useState(() => createInitialTree());
  const [currentNodeId, setCurrentNodeId] = useState('root');
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [pendingPromotion, setPendingPromotion] = useState(null);

  const [startMenuVisible, setStartMenuVisible] = useState(true);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [editorModalOpen, setEditorModalOpen] = useState(false);
  const [appMode, setAppMode] = useState('analyze'); // 'analyze' | 'openings' | 'play_engine'
  const [engineChallengeLabel, setEngineChallengeLabel] = useState('Master (Max)');
  const [resignedSide, setResignedSide] = useState(null);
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
      localStorage.setItem(PREFS_KEY, JSON.stringify({ boardTheme, soundEnabled }));
    } catch {
      // ignore
    }
  }, [boardTheme, soundEnabled]);

  // Engine state
  const [analysisEnabled, setAnalysisEnabled] = useState(true);
  const [vsEngine, setVsEngine] = useState(false);
  const [skillLevel, setSkillLevel] = useState(20);
  const [showArrows, setShowArrows] = useState(true);
  const [targetDepth, setTargetDepth] = useState(20);
  const [multiPV, setMultiPV] = useState(3);
  const [currentDepth, setCurrentDepth] = useState(0);
  const [pvLines, setPvLines] = useState(() => new Map());
  const [hoveredPvMove, setHoveredPvMove] = useState(null);
  const [engineError, setEngineError] = useState(null);
  const [engineLabel, setEngineLabel] = useState('Stockfish 19');

  // Game Review state
  const [reviewState, setReviewState] = useState(null);
  const reviewRef = useRef(null);

  // Openings & Practice state
  const [ecoLoaded, setEcoLoaded] = useState(false);
  const [ecoError, setEcoError] = useState(null);
  const [ecoByPos, setEcoByPos] = useState(() => new Map());
  const [allOpenings, setAllOpenings] = useState([]);
  const [activeOpeningNotes, setActiveOpeningNotes] = useState(null);
  const [practice, setPractice] = useState(null);
  const [practiceFeedback, setPracticeFeedback] = useState('');
  const [practiceError, setPracticeError] = useState(false);
  const [completedOpenings, setCompletedOpenings] = useState({});

  const engineRef = useRef(null);
  const searchIdRef = useRef(0);
  const searchStartedAtRef = useRef(0);
  const treeRef = useRef(tree);
  const currentNodeIdRef = useRef(currentNodeId);
  const appModeRef = useRef(appMode);
  const analysisEnabledRef = useRef(analysisEnabled);
  const vsEngineRef = useRef(vsEngine);
  const skillLevelRef = useRef(skillLevel);
  const resignedSideRef = useRef(resignedSide);
  const practiceRef = useRef(practice);
  const orientationRef = useRef(orientation);
  const soundEnabledRef = useRef(soundEnabled);

  treeRef.current = tree;
  currentNodeIdRef.current = currentNodeId;
  appModeRef.current = appMode;
  analysisEnabledRef.current = analysisEnabled;
  vsEngineRef.current = vsEngine;
  skillLevelRef.current = skillLevel;
  resignedSideRef.current = resignedSide;
  practiceRef.current = practice;
  orientationRef.current = orientation;
  soundEnabledRef.current = soundEnabled;

  const currentNode = tree.nodes[currentNodeId] || tree.nodes[tree.rootId];
  const currentPath = useMemo(
    () => getPathToNode(tree, currentNode.id),
    [tree, currentNode.id]
  );
  const chess = useMemo(() => new Chess(currentNode.fen), [currentNode.fen]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare) return [];
    return chess.moves({ square: selectedSquare, verbose: true });
  }, [chess, selectedSquare]);

  const popularOpenings = useMemo(
    () =>
      POPULAR_OPENINGS.map((o) => ({
        ...o,
        searchText: `${o.name} ${o.moves} ${o.difficulty}`.toLowerCase(),
      })),
    []
  );

  // Trigger Stockfish analysis
  const triggerAnalysis = useCallback(
    (fenOverride) => {
      if (reviewRef.current?.running) return;

      const curNode =
        treeRef.current.nodes[currentNodeIdRef.current] ||
        treeRef.current.nodes[treeRef.current.rootId];
      const targetFen = fenOverride || curNode.fen;
      const c = new Chess(targetFen);
      searchIdRef.current += 1;
      const sid = searchIdRef.current;

      setCurrentDepth(0);
      setPvLines(new Map());
      setHoveredPvMove(null);

      if (!engineRef.current) return;

      const isActivelyDrilling =
        Boolean(practiceRef.current) &&
        practiceRef.current.index < practiceRef.current.sanMoves.length;
      const isAtLatest = !getNextMainNodeId(treeRef.current, curNode.id);
      const engineTurnToMove =
        vsEngineRef.current &&
        !isActivelyDrilling &&
        !resignedSideRef.current &&
        isAtLatest &&
        c.turn() !== orientationRef.current;

      const isFreshBoard =
        curNode.ply === 0 && targetFen === DEFAULT_START_FEN && !engineTurnToMove;

      if ((!analysisEnabledRef.current && !engineTurnToMove) || isFreshBoard) {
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

      searchStartedAtRef.current = performance.now();
      engineRef.current.analyze({
        fen: targetFen,
        depth: engineTurnToMove ? Math.min(14, targetDepth) : targetDepth,
        multiPV: engineTurnToMove ? 1 : multiPV,
        skillLevel: engineTurnToMove ? skillLevelRef.current : 20,
        searchId: sid,
      });
    },
    [targetDepth, multiPV]
  );

  const executeMove = useCallback((fromSq, toSq, promotion = undefined, autoType = null) => {
    const curTree = treeRef.current;
    const curId = currentNodeIdRef.current;
    const curNode = curTree.nodes[curId] || curTree.nodes[curTree.rootId];
    const c = new Chess(curNode.fen);

    let moveObj = null;
    try {
      moveObj = c.move({ from: fromSq, to: toSq, promotion });
    } catch {
      return false;
    }
    if (!moveObj) return false;

    // Practice validation for user moves
    const p = practiceRef.current;
    if (p && autoType !== 'practice' && p.index < p.sanMoves.length) {
      const expectedSan = p.sanMoves[p.index];
      if (moveObj.san !== expectedSan) {
        setPracticeFeedback(
          `Not quite — expected ${expectedSan} (click the yellow bulb for Hint)`
        );
        setPracticeError(true);
        playChessSound('illegal', soundEnabledRef.current);
        setSelectedSquare(null);

        const key = getOpeningKey(p.opening);
        setCompletedOpenings((prev) => {
          const prevEntry = prev[key] || {};
          const next = {
            ...prev,
            [key]: {
              ...prevEntry,
              mistakes: (prevEntry.mistakes || 0) + 1,
              lastPracticedAt: new Date().toISOString(),
            },
          };
          saveCompletedOpenings(next);
          return next;
        });
        return false;
      }
      setPractice({ ...p, index: p.index + 1, hintMove: null });
      setPracticeError(false);
    }

    const { tree: nextTree, nodeId: nextId } = addMoveToTree(
      curTree,
      curNode.id,
      moveObj,
      c.fen()
    );
    setTree(nextTree);
    setCurrentNodeId(nextId);

    if (c.inCheck()) {
      playChessSound('check', soundEnabledRef.current);
    } else if (moveObj.promotion) {
      playChessSound('promote', soundEnabledRef.current);
    } else if (moveObj.flags.includes('k') || moveObj.flags.includes('q')) {
      playChessSound('castle', soundEnabledRef.current);
    } else if (moveObj.captured) {
      playChessSound('capture', soundEnabledRef.current);
    } else {
      playChessSound('move', soundEnabledRef.current);
    }

    setSelectedSquare(null);
    return true;
  }, []);

  // Initialize Engine Client
  useEffect(() => {
    const client = createEngineClient({
      onReady: () => {
        triggerAnalysis();
      },
      onInfo: (data) => {
        if (reviewRef.current?.running && data.searchId === reviewRef.current.searchId) {
          if (data.multipv === 1) {
            reviewRef.current.lastScore = {
              scoreType: data.scoreType,
              scoreValue: data.scoreValue,
            };
          }
          return;
        }

        if (
          appModeRef.current === 'play_engine' ||
          data.searchId !== searchIdRef.current ||
          !analysisEnabledRef.current
        ) {
          return;
        }
        const curNode =
          treeRef.current.nodes[currentNodeIdRef.current] ||
          treeRef.current.nodes[treeRef.current.rootId];
        const { text, firstMove } = convertPvUciToSan(Chess, curNode.fen, data.pv);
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
      onBestMove: (data) => {
        // Handle Game Review step completion
        if (reviewRef.current?.running && data.searchId === reviewRef.current.searchId) {
          const rev = reviewRef.current;
          const score = rev.lastScore || { scoreType: 'cp', scoreValue: 0 };
          const node = rev.path[rev.idx];
          const cpWhite = scoreToWhiteCp(score.scoreType, score.scoreValue);

          let tag = null;
          if (rev.idx > 0) {
            const prevCp = rev.prevCpWhite;
            const movedWhite = node.ply % 2 === 1;
            const cpLoss = movedWhite ? Math.max(0, prevCp - cpWhite) : Math.max(0, cpWhite - prevCp);
            tag = classifyMoveLoss(cpLoss);
            if (movedWhite) rev.whiteLosses.push(cpLoss);
            else rev.blackLosses.push(cpLoss);
            if (rev.counts[tag] !== undefined) rev.counts[tag] += 1;
          }

          rev.prevCpWhite = cpWhite;
          rev.points.push({
            nodeId: node.id,
            scoreType: score.scoreType,
            scoreValue: score.scoreValue,
            tag,
          });

          const nextIdx = rev.idx + 1;
          if (nextIdx >= rev.path.length) {
            const whiteAccuracy = accuracyFromAvgLoss(rev.whiteLosses);
            const blackAccuracy = accuracyFromAvgLoss(rev.blackLosses);
            const finalState = {
              running: false,
              progress: rev.path.length,
              total: rev.path.length,
              points: [...rev.points],
              counts: { ...rev.counts },
              whiteAccuracy,
              blackAccuracy,
            };
            reviewRef.current = null;
            setReviewState(finalState);
            triggerAnalysis();
            return;
          }

          rev.idx = nextIdx;
          rev.lastScore = null;
          searchIdRef.current += 1;
          rev.searchId = searchIdRef.current;
          setReviewState({
            running: true,
            progress: nextIdx,
            total: rev.path.length,
            points: [...rev.points],
            counts: { ...rev.counts },
            whiteAccuracy: 0,
            blackAccuracy: 0,
          });
          engineRef.current.analyze({
            fen: rev.path[nextIdx].fen,
            depth: 12,
            multiPV: 1,
            skillLevel: 20,
            searchId: rev.searchId,
          });
          return;
        }

        // Handle Play vs Stockfish auto-reply
        const isActivelyDrilling =
          Boolean(practiceRef.current) &&
          practiceRef.current.index < practiceRef.current.sanMoves.length;
        const curNodeForReply =
          treeRef.current.nodes[currentNodeIdRef.current] ||
          treeRef.current.nodes[treeRef.current.rootId];
        const isAtLatestReply = !getNextMainNodeId(treeRef.current, curNodeForReply.id);
        if (
          vsEngineRef.current &&
          !isActivelyDrilling &&
          !resignedSideRef.current &&
          isAtLatestReply &&
          data.searchId === searchIdRef.current &&
          data.bestmove &&
          data.bestmove !== '(none)'
        ) {
          const curNode =
            treeRef.current.nodes[currentNodeIdRef.current] ||
            treeRef.current.nodes[treeRef.current.rootId];
          const c = new Chess(curNode.fen);
          if (!c.isGameOver() && c.turn() !== orientationRef.current) {
            const from = data.bestmove.slice(0, 2);
            const to = data.bestmove.slice(2, 4);
            const promo = data.bestmove.length > 4 ? data.bestmove[4] : undefined;
            const elapsed = performance.now() - searchStartedAtRef.current;
            const delayMs = Math.max(250, 650 - elapsed);
            setTimeout(() => {
              executeMove(from, to, promo, 'engine');
            }, delayMs);
          }
        }
      },
      onError: (msg) => setEngineError(msg),
    });

    engineRef.current = client;
    setEngineLabel(client.label);
  }, [triggerAnalysis, executeMove]);

  // Re-run analysis when position or settings change
  useEffect(() => {
    triggerAnalysis(currentNode.fen);
  }, [currentNode.fen, analysisEnabled, vsEngine, skillLevel, targetDepth, multiPV, triggerAnalysis]);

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

  // Load saved completed openings & mistake stats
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

  const resetGame = useCallback((nextOrientation = orientationRef.current, customFen = null) => {
    if (reviewRef.current) {
      reviewRef.current = null;
      setReviewState(null);
    }
    setOrientation(nextOrientation);
    setTree(createInitialTree(customFen));
    setCurrentNodeId('root');
    setSelectedSquare(null);
    setPendingPromotion(null);
    setPractice(null);
    setPracticeFeedback('');
    setPracticeError(false);
    setActiveOpeningNotes(null);
    setResignedSide(null);
  }, []);

  const jumpToNode = useCallback((nodeId) => {
    if (!treeRef.current.nodes[nodeId]) return;
    setCurrentNodeId(nodeId);
    setSelectedSquare(null);
  }, []);

  // Auto-play opponent's book move in Practice Mode
  useEffect(() => {
    if (!practice) return;
    if (practice.index >= practice.sanMoves.length) {
      setPracticeFeedback(
        vsEngine
          ? 'Opening complete! Continue playing vs Stockfish.'
          : 'Opening complete! Continue playing or toggle vs Engine.'
      );
      setPracticeError(false);

      const key = getOpeningKey(practice.opening);
      setCompletedOpenings((prev) => {
        const prevEntry = prev[key] || {};
        const next = {
          ...prev,
          [key]: {
            ...prevEntry,
            completedAt: new Date().toISOString(),
            side: orientation,
            attempts: (prevEntry.attempts || 0) + 1,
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
        const curNode = treeRef.current.nodes[currentNodeIdRef.current];
        const c = new Chess(curNode.fen);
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
        executeMove(moveObj.from, moveObj.to, moveObj.promotion, 'practice');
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
      if (
        appMode === 'play_engine' &&
        (resignedSide || chess.turn() !== orientation || Boolean(getNextMainNodeId(tree, currentNode.id)))
      ) {
        return false;
      }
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
    [chess, executeMove, appMode, orientation, resignedSide, tree, currentNode.id]
  );

  const handleSelectSquare = useCallback(
    (sqName) => {
      if (!sqName) {
        setSelectedSquare(null);
        return;
      }
      if (
        appMode === 'play_engine' &&
        (resignedSide || chess.turn() !== orientation || Boolean(getNextMainNodeId(tree, currentNode.id)))
      ) {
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
    [chess, selectedSquare, legalTargets, tryMove, appMode, orientation, resignedSide, tree, currentNode.id]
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
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft' && currentNode.parentId) {
        jumpToNode(currentNode.parentId);
      } else if (e.key === 'ArrowRight') {
        const nextId = getNextMainNodeId(tree, currentNode.id);
        if (nextId) jumpToNode(nextId);
      } else if (e.key === 'Home') {
        jumpToNode(tree.rootId);
      } else if (e.key === 'End') {
        jumpToNode(getLastMainNodeId(tree, currentNode.id));
      } else if (e.key.toLowerCase() === 'f') {
        setOrientation((o) => (o === 'w' ? 'b' : 'w'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [jumpToNode, tree, currentNode]);

  const loadOpening = (opening) => {
    const sanMoves = parseSanMovesFromPgnText(opening.moves);
    const c = new Chess();
    let nextTree = createRootTree(c.fen());
    let curId = nextTree.rootId;

    for (const san of sanMoves) {
      let moveObj;
      try {
        moveObj = c.move(san);
      } catch {
        break;
      }
      if (!moveObj) break;
      const res = addMoveToTree(nextTree, curId, moveObj, c.fen());
      nextTree = res.tree;
      curId = res.nodeId;
    }

    setPractice(null);
    setReviewState(null);
    setTree(nextTree);
    setCurrentNodeId(curId);
    setSelectedSquare(null);
    setActiveOpeningNotes(
      opening.notes
        ? { name: opening.name, notes: opening.notes }
        : POPULAR_OPENINGS.find((p) => p.name === opening.name) || null
    );
  };

  const startPractice = (opening) => {
    const sanMoves = parseSanMovesFromPgnText(opening.moves);
    if (sanMoves.length === 0) return;

    if (opening.side && opening.side !== orientation) {
      setOrientation(opening.side);
    }
    setTree(createInitialTree());
    setCurrentNodeId('root');
    setSelectedSquare(null);
    setActiveOpeningNotes(
      opening.notes
        ? { name: opening.name, notes: opening.notes }
        : POPULAR_OPENINGS.find((p) => p.name === opening.name) || null
    );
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

  const handleImportPgn = (pgnText) => {
    const c = new Chess();
    try {
      c.loadPgn(pgnText);
    } catch {
      return false;
    }
    const moves = c.history({ verbose: true });
    if (moves.length === 0) return false;

    const fresh = new Chess();
    let nextTree = createRootTree(fresh.fen());
    let curId = nextTree.rootId;
    for (const m of moves) {
      const res = addMoveToTree(nextTree, curId, m, m.after);
      nextTree = res.tree;
      curId = res.nodeId;
    }

    setPractice(null);
    setReviewState(null);
    setTree(nextTree);
    setCurrentNodeId(curId);
    setSelectedSquare(null);
    return true;
  };

  const handleImportFen = (fenText) => {
    try {
      const c = new Chess(fenText);
      resetGame(orientation, c.fen());
      return true;
    } catch {
      return false;
    }
  };

  const handleToggleReview = () => {
    if (reviewRef.current?.running) {
      reviewRef.current = null;
      setReviewState(null);
      engineRef.current?.stop();
      triggerAnalysis();
      return;
    }

    const path = getMainlinePath(tree);
    if (path.length <= 1 || !engineRef.current) return;

    searchIdRef.current += 1;
    const sid = searchIdRef.current;
    reviewRef.current = {
      running: true,
      path,
      idx: 0,
      searchId: sid,
      lastScore: null,
      prevCpWhite: 20,
      points: [],
      whiteLosses: [],
      blackLosses: [],
      counts: { Best: 0, Good: 0, Inaccuracy: 0, Mistake: 0, Blunder: 0 },
    };

    setReviewState({
      running: true,
      progress: 0,
      total: path.length,
      points: [],
      counts: null,
      whiteAccuracy: 0,
      blackAccuracy: 0,
    });

    engineRef.current.analyze({
      fen: path[0].fen,
      depth: 12,
      multiPV: 1,
      skillLevel: 20,
      searchId: sid,
    });
  };

  // Derived position status & opening
  let positionStatus = `Move ${Math.ceil(currentNode.ply / 2)}`;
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
  } else if (currentNode.ply === 0) {
    positionStatus =
      activeTab === 'openings'
        ? 'Pick an opening to Load or Practice'
        : 'Ready — make a move';
  }

  const detectedOpening = useMemo(
    () =>
      ecoLoaded
        ? detectOpeningForHistory(ecoByPos, currentPath, currentPath.length - 1)
        : null,
    [ecoLoaded, ecoByPos, currentPath]
  );

  const bookMoves = useMemo(
    () => (ecoLoaded ? findNextBookMoves(Chess, currentNode.fen, ecoByPos) : []),
    [ecoLoaded, currentNode.fen, ecoByPos]
  );

  const nextMainId = getNextMainNodeId(tree, currentNode.id);
  const lastMainId = getLastMainNodeId(tree, currentNode.id);

  let pgnResult = '*';
  let engineGameResult = null;
  if (resignedSide) {
    pgnResult = resignedSide === 'w' ? '0-1' : '1-0';
    engineGameResult = 'You Resigned';
  } else if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'b' : 'w';
    pgnResult = winner === 'w' ? '1-0' : '0-1';
    engineGameResult = winner === orientation ? 'You Won by Checkmate!' : 'Stockfish Won by Checkmate';
  } else if (chess.isDraw()) {
    pgnResult = '1/2-1/2';
    engineGameResult = 'Game Drawn';
  }

  const currentPgn = useMemo(
    () =>
      serializeTreeToPgn(tree, {
        result: pgnResult,
        white:
          appMode === 'play_engine'
            ? orientation === 'w'
              ? 'You'
              : `Stockfish (${engineChallengeLabel})`
            : 'White',
        black:
          appMode === 'play_engine'
            ? orientation === 'b'
              ? 'You'
              : `Stockfish (${engineChallengeLabel})`
            : 'Black',
      }),
    [tree, pgnResult, appMode, orientation, engineChallengeLabel]
  );

  let engineStatusText = `depth=${currentDepth} | ${engineLabel}`;
  if (engineError) engineStatusText = `Engine error: ${engineError}`;
  else if (!analysisEnabled && !vsEngine) engineStatusText = `Paused | ${engineLabel}`;
  else if (currentNode.ply === 0 && currentNode.fen === DEFAULT_START_FEN && !vsEngine) {
    engineStatusText = `Ready | ${engineLabel}`;
  } else if (chess.isGameOver()) engineStatusText = `Game Over | ${engineLabel}`;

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
        hideEvalBar={appMode === 'play_engine'}
        isPracticing={Boolean(practice)}
        canShowHint={Boolean(practice) && practice.index < practice.sanMoves.length}
        practiceError={practiceError}
        practiceErrorMessage={practiceError ? practiceFeedback : ''}
        onPracticeHint={handlePracticeHint}
        activeOpeningNotes={activeOpeningNotes}
        onDismissNotes={() => setActiveOpeningNotes(null)}
        pendingPromotion={pendingPromotion}
        onResolvePromotion={handleResolvePromotion}
      />

      <aside className="analysis-panel">
        <header className="panel-header">
          <div className="panel-header-top">
            <div className="panel-tabs">
              <button
                className={`tab-btn ${activeTab === 'analysis' ? 'active' : ''}`}
                onClick={() => setActiveTab('analysis')}
              >
                <img className="app-logo" src="./assets/logo.svg" alt="" />{' '}
                {appMode === 'play_engine' ? 'Moves' : 'Analysis'}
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

            <button
              className="action-btn menu-btn"
              title="Open starting menu"
              onClick={() => setStartMenuVisible(true)}
            >
              &#9776; Menu
            </button>
          </div>

          <div className="header-actions">
            <div className="side-toggle" title="Choose which side is at the bottom">
              <button
                className={`side-btn ${orientation === 'w' ? 'active' : ''}`}
                onClick={() => setOrientation('w')}
              >
                <span className="side-dot white" /> White
              </button>
              <button
                className={`side-btn ${orientation === 'b' ? 'active' : ''}`}
                onClick={() => setOrientation('b')}
              >
                <span className="side-dot black" /> Black
              </button>
            </div>
            <button
              className="action-btn new-game-btn"
              title="Reset to starting position"
              onClick={() => resetGame(orientation)}
            >
              &#8634; New Game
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
          {(currentNode.ply > 0 || activeTab === 'analysis') && (
            <span className="turn-pill">
              {chess.turn() === 'w' ? "White's turn" : "Black's turn"}
            </span>
          )}
        </section>

        <AnalysisPanel
          active={activeTab === 'analysis'}
          playEngineMode={appMode === 'play_engine'}
          engineChallengeLabel={engineChallengeLabel}
          engineGameResult={engineGameResult}
          onResignEngineGame={() => setResignedSide(orientation)}
          onRematchEngineGame={() => resetGame(orientation)}
          onSwitchToAnalysis={() => {
            setAppMode('analyze');
            setVsEngine(false);
            setAnalysisEnabled(true);
            setResignedSide(null);
          }}
          analysisEnabled={analysisEnabled}
          onToggleAnalysis={setAnalysisEnabled}
          vsEngine={vsEngine}
          onToggleVsEngine={setVsEngine}
          skillLevel={skillLevel}
          onChangeSkillLevel={setSkillLevel}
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
          tree={tree}
          currentNodeId={currentNode.id}
          onJumpToNode={jumpToNode}
          onOpenImportExport={() => setImportModalOpen(true)}
          onOpenBoardEditor={() => setEditorModalOpen(true)}
          reviewState={reviewState}
          onToggleReview={handleToggleReview}
          isGameOver={chess.isGameOver()}
          isCheckmate={chess.isCheckmate()}
          isDraw={chess.isDraw()}
          isFreshBoard={currentNode.ply === 0 && currentNode.fen === DEFAULT_START_FEN && !vsEngine}
        />

        <OpeningsPanel
          active={activeTab === 'openings'}
          ply={currentNode.ply}
          ecoLoaded={ecoLoaded}
          ecoError={ecoError}
          bookMoves={bookMoves}
          allOpenings={allOpenings}
          popularOpenings={popularOpenings}
          onPlayBookMove={(m) => executeMove(m.from, m.to, m.promotion)}
          onLoadOpening={loadOpening}
          onStartPractice={startPractice}
          practice={practice}
          practiceFeedback={practiceFeedback}
          practiceError={practiceError}
          completedOpenings={completedOpenings}
          onExportProgress={() => {
            const blob = new Blob([JSON.stringify(completedOpenings, null, 2)], {
              type: 'application/json',
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'analyze-chess-progress.json';
            a.click();
            URL.revokeObjectURL(url);
          }}
          onImportProgress={(file) => {
            const reader = new FileReader();
            reader.onload = () => {
              try {
                const parsed = JSON.parse(String(reader.result || '{}'));
                if (parsed && typeof parsed === 'object') {
                  const merged = { ...completedOpenings, ...parsed };
                  setCompletedOpenings(merged);
                  saveCompletedOpenings(merged);
                }
              } catch {
                // ignore invalid JSON
              }
            };
            reader.readAsText(file);
          }}
          vsEngine={vsEngine}
          onToggleVsEngine={setVsEngine}
          onPracticeHint={handlePracticeHint}
          onPracticeRestart={() => practice && startPractice(practice.opening)}
          onPracticeExit={() => resetGame(orientation)}
        />

        <footer className="nav-bar">
          <button
            className="nav-btn"
            disabled={!currentNode.parentId}
            title="First move (Home)"
            onClick={() => jumpToNode(tree.rootId)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6h2v12H6V6zm3.5 6l8.5 6V6l-8.5 6z" fill="currentColor" />
            </svg>
          </button>
          <button
            className="nav-btn"
            disabled={!currentNode.parentId}
            title="Previous move (Left Arrow)"
            onClick={() => currentNode.parentId && jumpToNode(currentNode.parentId)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" fill="currentColor" />
            </svg>
          </button>
          <button
            className="nav-btn"
            disabled={!nextMainId}
            title="Next move (Right Arrow)"
            onClick={() => nextMainId && jumpToNode(nextMainId)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8.59 16.59L10 18l6-6-6-6-1.41 1.41L13.17 12z" fill="currentColor" />
            </svg>
          </button>
          <button
            className="nav-btn"
            disabled={!nextMainId}
            title="Last move (End)"
            onClick={() => jumpToNode(lastMainId)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" fill="currentColor" />
            </svg>
          </button>
          <button
            className="nav-btn nav-flip"
            title="Flip board (F)"
            onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M7 7V3L2 8l5 5V9h7V7H7zm10 4v4h-7v2h7v4l5-5-5-5z"
                fill="currentColor"
              />
            </svg>
          </button>
        </footer>
      </aside>

      <StartMenuModal
        visible={startMenuVisible}
        orientation={orientation}
        onSelectSide={setOrientation}
        onStartAnalyze={() => {
          setStartMenuVisible(false);
          setAppMode('analyze');
          setVsEngine(false);
          setAnalysisEnabled(true);
          setOpeningsTabVisible(false);
          setActiveTab('analysis');
          resetGame(orientation);
        }}
        onStartPlayEngine={(lvl) => {
          setStartMenuVisible(false);
          setAppMode('play_engine');
          setEngineChallengeLabel(`${lvl.label} (${lvl.rating})`);
          setSkillLevel(lvl.skill);
          setVsEngine(true);
          setAnalysisEnabled(false);
          setOpeningsTabVisible(false);
          setActiveTab('analysis');
          resetGame(orientation);
        }}
        onStartOpenings={() => {
          setStartMenuVisible(false);
          setAppMode('openings');
          setVsEngine(false);
          setAnalysisEnabled(true);
          setOpeningsTabVisible(true);
          setActiveTab('openings');
          resetGame(orientation);
        }}
        onStartCustomPosition={() => {
          setStartMenuVisible(false);
          setAppMode('analyze');
          setVsEngine(false);
          setAnalysisEnabled(true);
          setOpeningsTabVisible(false);
          setActiveTab('analysis');
          setEditorModalOpen(true);
        }}
      />

      <ImportExportModal
        visible={importModalOpen}
        currentPgn={currentPgn}
        currentFen={currentNode.fen}
        onClose={() => setImportModalOpen(false)}
        onOpenEditor={() => setEditorModalOpen(true)}
        onImportPgn={handleImportPgn}
        onImportFen={handleImportFen}
      />

      <BoardEditorModal
        visible={editorModalOpen}
        initialFen={currentNode.fen}
        orientation={orientation}
        onClose={() => setEditorModalOpen(false)}
        onStartAnalyzeFen={(fen) => {
          setAppMode('analyze');
          setVsEngine(false);
          setAnalysisEnabled(true);
          setOpeningsTabVisible(false);
          setActiveTab('analysis');
          resetGame(orientation, fen);
        }}
        onStartPlayEngineFen={(fen) => {
          setAppMode('play_engine');
          setVsEngine(true);
          setAnalysisEnabled(false);
          setOpeningsTabVisible(false);
          setActiveTab('analysis');
          resetGame(orientation, fen);
        }}
      />
    </div>
  );
}

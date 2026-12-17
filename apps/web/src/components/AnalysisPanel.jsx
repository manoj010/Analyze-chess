import React, { useEffect, useRef, useState } from 'react';
import { formatScore } from '@shared/uci.js';
import { getMainlinePath } from '@shared/moveTree.js';
import GameReviewSection from './GameReviewSection.jsx';

const TAG_BADGE = {
  Best: { text: '★', cls: 'tag-best' },
  Inaccuracy: { text: '?!', cls: 'tag-inacc' },
  Mistake: { text: '?', cls: 'tag-mistake' },
  Blunder: { text: '??', cls: 'tag-blunder' },
};

function renderVariationNodes(tree, startNodeId, currentNodeId, onJumpToNode) {
  const chips = [];
  let cur = tree.nodes[startNodeId];
  let first = true;
  while (cur) {
    const moveNum = Math.ceil(cur.ply / 2);
    const isWhite = cur.ply % 2 === 1;
    const prefix = isWhite ? `${moveNum}. ` : first ? `${moveNum}... ` : '';
    const node = cur;
    chips.push(
      <span
        key={node.id}
        className={`var-move ${currentNodeId === node.id ? 'active' : ''}`}
        onClick={() => onJumpToNode(node.id)}
      >
        {prefix}
        {node.san}
      </span>
    );
    first = false;
    cur = node.children && node.children.length > 0 ? tree.nodes[node.children[0]] : null;
  }
  return chips;
}

export default function AnalysisPanel({
  active,
  playEngineMode,
  engineChallengeLabel,
  engineGameResult,
  onResignEngineGame,
  onRematchEngineGame,
  onSwitchToAnalysis,
  analysisEnabled,
  onToggleAnalysis,
  vsEngine,
  onToggleVsEngine,
  skillLevel,
  onChangeSkillLevel,
  engineStatusText,
  targetDepth,
  onChangeDepth,
  multiPV,
  onChangeMultiPV,
  showArrows,
  onToggleArrows,
  boardTheme,
  onChangeBoardTheme,
  soundEnabled,
  onToggleSound,
  pvLines,
  onHoverPvMove,
  onPlayMove,
  tree,
  currentNodeId,
  onJumpToNode,
  onOpenImportExport,
  onOpenBoardEditor,
  reviewState,
  onToggleReview,
  isGameOver,
  isCheckmate,
  isDraw,
  isFreshBoard,
}) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [expandedPv, setExpandedPv] = useState(() => new Set());
  const settingsRef = useRef(null);
  const activeMoveRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target)) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  useEffect(() => {
    if (activeMoveRef.current) {
      activeMoveRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [currentNodeId]);

  const toggleExpand = (idx) => {
    setExpandedPv((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const pvEntries = [...pvLines.entries()].sort((a, b) => a[0] - b[0]);
  const mainline = getMainlinePath(tree);
  const reviewMap = new Map();
  if (reviewState?.points) {
    for (const pt of reviewState.points) {
      reviewMap.set(pt.nodeId, pt);
    }
  }

  const moveRows = [];
  for (let i = 1; i < mainline.length; i += 2) {
    const wNode = mainline[i];
    const bNode = mainline[i + 1] || null;
    const wParent = tree.nodes[wNode.parentId];
    const bParent = bNode ? tree.nodes[bNode.parentId] : null;
    const variations = [];

    if (wParent && wParent.children.length > 1) {
      for (let v = 1; v < wParent.children.length; v++) {
        variations.push(wParent.children[v]);
      }
    }
    if (bParent && bParent.children.length > 1) {
      for (let v = 1; v < bParent.children.length; v++) {
        variations.push(bParent.children[v]);
      }
    }

    moveRows.push({
      moveNumber: Math.ceil(wNode.ply / 2),
      white: wNode,
      black: bNode,
      variations,
    });
  }

  return (
    <div className={`tab-pane ${active ? 'active' : ''}`}>
      {playEngineMode ? (
        <section className="play-engine-banner">
          <div className="play-engine-info">
            <strong>
              {engineGameResult ? engineGameResult : 'Playing vs Stockfish'}
            </strong>
            <span>Level: {engineChallengeLabel}</span>
          </div>
          <div className="play-engine-actions">
            {engineGameResult || isGameOver ? (
              <>
                <button className="mini-btn" onClick={onRematchEngineGame}>
                  Rematch
                </button>
                <button className="mini-btn primary" onClick={onSwitchToAnalysis}>
                  Analyze Game
                </button>
              </>
            ) : (
              <button className="mini-btn" onClick={onResignEngineGame}>
                Resign
              </button>
            )}
          </div>
        </section>
      ) : (
        <>
          {/* Engine Bar */}
          <section className="engine-bar" ref={settingsRef}>
        <label className="switch-label">
          <input
            type="checkbox"
            checked={analysisEnabled}
            onChange={(e) => onToggleAnalysis(e.target.checked)}
          />
          <span className="switch-slider" />
          <span className="switch-text">Analysis</span>
        </label>

        <div className="engine-meta">
          <span>{engineStatusText}</span>
          <button
            className="icon-btn"
            title="Engine settings"
            onClick={(e) => {
              e.stopPropagation();
              setSettingsOpen((o) => !o);
            }}
          >
            &#9881;
          </button>
        </div>

        {settingsOpen && (
          <div className="settings-popover">
            <div className="setting-row">
              <label htmlFor="input-depth">Target Depth</label>
              <input
                id="input-depth"
                type="number"
                min={6}
                max={35}
                value={targetDepth}
                onChange={(e) =>
                  onChangeDepth(Math.max(6, Math.min(35, parseInt(e.target.value, 10) || 20)))
                }
              />
            </div>
            <div className="setting-row">
              <label htmlFor="input-multipv">Lines (MultiPV)</label>
              <input
                id="input-multipv"
                type="number"
                min={1}
                max={5}
                value={multiPV}
                onChange={(e) =>
                  onChangeMultiPV(Math.max(1, Math.min(5, parseInt(e.target.value, 10) || 3)))
                }
              />
            </div>
            <div className="setting-row">
              <label htmlFor="input-skill">Engine Skill ({skillLevel})</label>
              <input
                id="input-skill"
                type="range"
                min={0}
                max={20}
                value={skillLevel}
                onChange={(e) => onChangeSkillLevel(parseInt(e.target.value, 10))}
              />
            </div>
            <div className="setting-row">
              <label htmlFor="select-theme">Board Theme</label>
              <select
                id="select-theme"
                value={boardTheme}
                onChange={(e) => onChangeBoardTheme(e.target.value)}
              >
                <option value="icy">Icy Blue</option>
                <option value="wood">Classic Wood</option>
                <option value="green">Green</option>
              </select>
            </div>
            <div className="setting-row">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={showArrows}
                  onChange={(e) => onToggleArrows(e.target.checked)}
                />
                <span>Show best-move arrow</span>
              </label>
            </div>
            <div className="setting-row">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={soundEnabled}
                  onChange={(e) => onToggleSound(e.target.checked)}
                />
                <span>Sound effects</span>
              </label>
            </div>
          </div>
        )}
      </section>

      {/* Feature Toolbar: vs Engine, PGN/FEN, Game Review */}
      <section className="analysis-toolbar">
        <button
          className={`tool-pill ${vsEngine ? 'active' : ''}`}
          title="Play against Stockfish from current position"
          onClick={() => onToggleVsEngine(!vsEngine)}
        >
          {vsEngine ? 'vs Engine: ON' : 'vs Engine'}
        </button>
        <button
          className="tool-pill"
          title="Import or export PGN / FEN"
          onClick={onOpenImportExport}
        >
          PGN / FEN
        </button>
        <button
          className="tool-pill"
          title="Set up a custom board position"
          onClick={onOpenBoardEditor}
        >
          Setup Board
        </button>
        <button
          className={`tool-pill ${reviewState?.running ? 'active' : ''}`}
          disabled={mainline.length <= 1 && !reviewState?.running}
          title="Evaluate every move and calculate accuracy"
          onClick={onToggleReview}
        >
          {reviewState?.running ? 'Stop Review' : 'Review Game'}
        </button>
      </section>

      {/* Game Review Summary & Graph */}
      <GameReviewSection
        reviewState={reviewState}
        currentNodeId={currentNodeId}
        onJumpToNode={onJumpToNode}
      />

      {/* MultiPV Engine Lines */}
      <section className="pv-list">
        {!analysisEnabled ? (
          <div className="pv-empty">Analysis paused</div>
        ) : pvEntries.length === 0 ? (
          <div className="pv-empty">
            {isFreshBoard
              ? 'Make a move to start analysis'
              : isCheckmate
              ? 'Checkmate'
              : isDraw
              ? 'Draw'
              : isGameOver
              ? 'Game Over'
              : 'Analyzing position...'}
          </div>
        ) : (
          pvEntries.map(([idx, line]) => {
            const isWhiteAdv =
              line.scoreType === 'mate' ? line.scoreValue > 0 : line.scoreValue >= 0;
            const expanded = expandedPv.has(idx);
            return (
              <div
                key={idx}
                className={`pv-row ${expanded ? 'expanded' : ''}`}
                onMouseEnter={() => line.firstMove && onHoverPvMove(line.firstMove)}
                onMouseLeave={() => onHoverPvMove(null)}
                onClick={() => toggleExpand(idx)}
                onDoubleClick={() =>
                  line.firstMove &&
                  onPlayMove(
                    line.firstMove.from,
                    line.firstMove.to,
                    line.firstMove.promotion
                  )
                }
              >
                <span className={`pv-badge ${isWhiteAdv ? 'white-adv' : 'black-adv'}`}>
                  {formatScore(line.scoreType, line.scoreValue)}
                </span>
                <span className="pv-moves">{line.pvSan}</span>
                <span className="pv-expand">{expanded ? '▲' : '▼'}</span>
              </div>
            );
          })
        )}
      </section>
        </>
      )}

      {/* Move Tree */}
      <section className="move-list-container">
        <div className="move-list">
          {moveRows.map((row) => {
            const wReview = reviewMap.get(row.white.id);
            const bReview = row.black ? reviewMap.get(row.black.id) : null;
            const wTag = wReview?.tag ? TAG_BADGE[wReview.tag] : null;
            const bTag = bReview?.tag ? TAG_BADGE[bReview.tag] : null;

            return (
              <React.Fragment key={row.white.id}>
                <div className="move-row">
                  <span className="move-num">{row.moveNumber}.</span>
                  <span
                    ref={currentNodeId === row.white.id ? activeMoveRef : null}
                    className={`move-cell ${
                      currentNodeId === row.white.id ? 'active' : ''
                    }`}
                    onClick={() => onJumpToNode(row.white.id)}
                  >
                    {row.white.san}
                    {wTag && <span className={`move-tag ${wTag.cls}`}>{wTag.text}</span>}
                  </span>
                  {row.black ? (
                    <span
                      ref={currentNodeId === row.black.id ? activeMoveRef : null}
                      className={`move-cell ${
                        currentNodeId === row.black.id ? 'active' : ''
                      }`}
                      onClick={() => onJumpToNode(row.black.id)}
                    >
                      {row.black.san}
                      {bTag && <span className={`move-tag ${bTag.cls}`}>{bTag.text}</span>}
                    </span>
                  ) : (
                    <span className="move-cell empty" />
                  )}
                </div>
                {row.variations.length > 0 && (
                  <div className="variation-row">
                    {row.variations.map((varStartId) => (
                      <div key={varStartId} className="variation-line">
                        ({renderVariationNodes(tree, varStartId, currentNodeId, onJumpToNode)})
                      </div>
                    ))}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </section>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { formatScore } from '@shared/uci.js';

export default function AnalysisPanel({
  active,
  analysisEnabled,
  onToggleAnalysis,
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
  history,
  ply,
  onJumpToPly,
  isGameOver,
  isCheckmate,
  isDraw,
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
  }, [ply]);

  const toggleExpand = (idx) => {
    setExpandedPv((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const pvEntries = [...pvLines.entries()].sort((a, b) => a[0] - b[0]);

  const moveRows = [];
  for (let i = 1; i < history.length; i += 2) {
    moveRows.push({
      moveNumber: Math.ceil(i / 2),
      whiteIdx: i,
      white: history[i],
      blackIdx: i + 1,
      black: history[i + 1] || null,
    });
  }

  return (
    <div className={`tab-pane ${active ? 'active' : ''}`}>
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

      {/* MultiPV Engine Lines */}
      <section className="pv-list">
        {!analysisEnabled ? (
          <div className="pv-empty">Analysis paused</div>
        ) : pvEntries.length === 0 ? (
          <div className="pv-empty">
            {isCheckmate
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

      {/* Move List */}
      <section className="move-list-container">
        <div className="move-list">
          {moveRows.map((row) => (
            <div key={row.moveNumber} className="move-row">
              <span className="move-num">{row.moveNumber}.</span>
              <span
                ref={ply === row.whiteIdx ? activeMoveRef : null}
                className={`move-cell ${ply === row.whiteIdx ? 'active' : ''}`}
                onClick={() => onJumpToPly(row.whiteIdx)}
              >
                {row.white.san}
              </span>
              {row.black ? (
                <span
                  ref={ply === row.blackIdx ? activeMoveRef : null}
                  className={`move-cell ${ply === row.blackIdx ? 'active' : ''}`}
                  onClick={() => onJumpToPly(row.blackIdx)}
                >
                  {row.black.san}
                </span>
              ) : (
                <span className="move-cell empty" />
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

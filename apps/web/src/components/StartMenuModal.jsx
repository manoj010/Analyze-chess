import React, { useState } from 'react';
import { CHESS_PIECES } from '@shared/pieces.js';

const CHALLENGE_LEVELS = [
  { id: 'beginner', label: 'Beginner', rating: '~800 Elo', skill: 2 },
  { id: 'casual', label: 'Casual', rating: '~1200 Elo', skill: 6 },
  { id: 'intermediate', label: 'Intermediate', rating: '~1600 Elo', skill: 11 },
  { id: 'advanced', label: 'Advanced', rating: '~2100 Elo', skill: 16 },
  { id: 'master', label: 'Master', rating: 'Max Strength', skill: 20 },
];

export default function StartMenuModal({
  visible,
  orientation,
  onSelectSide,
  onStartAnalyze,
  onStartOpenings,
  onStartPlayEngine,
  onStartCustomPosition,
}) {
  const [pickingEngineLevel, setPickingEngineLevel] = useState(false);

  if (!visible) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal-card modal-menu">
        <h2 className="menu-title">
          <img className="menu-logo" src="./assets/logo.svg" alt="" /> Analyze-Chess
        </h2>

        {!pickingEngineLevel ? (
          <>
            <p>Choose your side, then pick a mode to begin.</p>

            <div className="menu-section-label">1. Starting Side</div>
            <div className="modal-choices">
              <button
                className={`choice-card ${orientation === 'w' ? 'selected' : ''}`}
                onClick={() => onSelectSide('w')}
              >
                <div
                  className="choice-piece"
                  dangerouslySetInnerHTML={{ __html: CHESS_PIECES.wK }}
                />
                <span className="choice-label">White</span>
              </button>
              <button
                className={`choice-card ${orientation === 'b' ? 'selected' : ''}`}
                onClick={() => onSelectSide('b')}
              >
                <div
                  className="choice-piece"
                  dangerouslySetInnerHTML={{ __html: CHESS_PIECES.bK }}
                />
                <span className="choice-label">Black</span>
              </button>
            </div>

            <div className="menu-section-label">2. Mode</div>
            <div className="modal-modes">
              <button className="mode-card" onClick={onStartAnalyze}>
                <span className="mode-icon">&#9816;</span>
                <div className="mode-text">
                  <strong>Practice / Analyze</strong>
                  <span>Move both sides freely with live Stockfish 19 analysis</span>
                </div>
              </button>
              <button
                className="mode-card"
                onClick={() => setPickingEngineLevel(true)}
              >
                <span className="mode-icon">&#9818;</span>
                <div className="mode-text">
                  <strong>Play with Engine</strong>
                  <span>Challenge Stockfish at your chosen skill level (no hints)</span>
                </div>
              </button>
              <button className="mode-card" onClick={onStartOpenings}>
                <span className="mode-icon">&#128214;</span>
                <div className="mode-text">
                  <strong>Openings</strong>
                  <span>12000+ openings, book moves &amp; practice drills</span>
                </div>
              </button>
              <button className="mode-card" onClick={onStartCustomPosition}>
                <span className="mode-icon">&#9820;</span>
                <div className="mode-text">
                  <strong>Custom Position</strong>
                  <span>Place pieces on the board as you want and start from there</span>
                </div>
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              Playing as <strong>{orientation === 'w' ? 'White' : 'Black'}</strong>. Pick
              a Stockfish challenge level:
            </p>
            <div className="challenge-list">
              {CHALLENGE_LEVELS.map((lvl) => (
                <button
                  key={lvl.id}
                  className="challenge-card"
                  onClick={() => {
                    setPickingEngineLevel(false);
                    onStartPlayEngine(lvl);
                  }}
                >
                  <strong>{lvl.label}</strong>
                  <span>{lvl.rating}</span>
                </button>
              ))}
            </div>
            <button
              className="action-btn back-menu-btn"
              onClick={() => setPickingEngineLevel(false)}
            >
              &larr; Back
            </button>
          </>
        )}
      </div>
    </div>
  );
}

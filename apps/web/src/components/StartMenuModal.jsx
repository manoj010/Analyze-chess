import React from 'react';
import { CHESS_PIECES } from '@shared/pieces.js';

export default function StartMenuModal({
  visible,
  orientation,
  onSelectSide,
  onStartAnalyze,
  onStartOpenings,
}) {
  if (!visible) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal-card modal-menu">
        <h2 className="menu-title">
          <img className="menu-logo" src="./assets/logo.svg" alt="" /> Analyze-Chess
        </h2>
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
          <button className="mode-card" onClick={onStartOpenings}>
            <span className="mode-icon">&#128214;</span>
            <div className="mode-text">
              <strong>Openings</strong>
              <span>12000+ openings, book moves &amp; practice drills</span>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { Chess } from 'chess.js';
import { CHESS_PIECES } from '@shared/pieces.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];
const PALETTE = [
  'wK', 'wQ', 'wR', 'wB', 'wN', 'wP',
  'bK', 'bQ', 'bR', 'bB', 'bN', 'bP',
];

function fenToGrid(fen) {
  const c = new Chess(fen);
  const b = c.board();
  return b.map((row) =>
    row.map((cell) => (cell ? cell.color + cell.type.toUpperCase() : null))
  );
}

function gridToFen(grid, turn) {
  const rows = grid.map((row) => {
    let out = '';
    let empty = 0;
    for (const p of row) {
      if (!p) {
        empty += 1;
      } else {
        if (empty > 0) {
          out += String(empty);
          empty = 0;
        }
        const letter = p[1];
        out += p[0] === 'w' ? letter.toUpperCase() : letter.toLowerCase();
      }
    }
    if (empty > 0) out += String(empty);
    return out;
  });
  return `${rows.join('/')} ${turn} - - 0 1`;
}

export default function BoardEditorModal({ visible, initialFen, onClose, onApplyFen }) {
  const [grid, setGrid] = useState(() => fenToGrid(initialFen));
  const [turn, setTurn] = useState(() => (initialFen.split(' ')[1] === 'b' ? 'b' : 'w'));
  const [brush, setBrush] = useState('wQ'); // piece key or 'ERASE'
  const [error, setError] = useState('');

  if (!visible) return null;

  const handleSquareClick = (r, f) => {
    setError('');
    setGrid((prev) => {
      const next = prev.map((row) => [...row]);
      next[r][f] = brush === 'ERASE' ? null : brush;
      return next;
    });
  };

  const handleClear = () => {
    setError('');
    setGrid(Array.from({ length: 8 }, () => Array(8).fill(null)));
  };

  const handleStartPos = () => {
    setError('');
    setGrid(fenToGrid(new Chess().fen()));
    setTurn('w');
  };

  const handleApply = () => {
    const fen = gridToFen(grid, turn);
    try {
      new Chess(fen);
      onApplyFen(fen);
      onClose();
    } catch {
      setError('Position must have exactly one White King and one Black King.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-editor" onClick={(e) => e.stopPropagation()}>
        <div className="import-header">
          <h3>Board Setup Editor</h3>
          <button className="icon-btn" onClick={onClose}>
            &#10005;
          </button>
        </div>

        <div className="editor-palette">
          {PALETTE.map((key) => (
            <button
              key={key}
              className={`palette-btn ${brush === key ? 'active' : ''}`}
              onClick={() => setBrush(key)}
              dangerouslySetInnerHTML={{ __html: CHESS_PIECES[key] }}
            />
          ))}
          <button
            className={`palette-btn erase ${brush === 'ERASE' ? 'active' : ''}`}
            title="Clear square"
            onClick={() => setBrush('ERASE')}
          >
            &#10005;
          </button>
        </div>

        <div className="editor-board">
          {RANKS.map((rank, r) =>
            FILES.map((file, f) => {
              const isLight = (r + f) % 2 === 0;
              const pieceKey = grid[r][f];
              return (
                <div
                  key={file + rank}
                  className={`editor-sq ${isLight ? 'light' : 'dark'}`}
                  onClick={() => handleSquareClick(r, f)}
                >
                  {pieceKey && (
                    <div
                      className="editor-piece"
                      dangerouslySetInnerHTML={{ __html: CHESS_PIECES[pieceKey] }}
                    />
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="editor-controls">
          <div className="side-toggle">
            <button
              className={`side-btn ${turn === 'w' ? 'active' : ''}`}
              onClick={() => setTurn('w')}
            >
              White to move
            </button>
            <button
              className={`side-btn ${turn === 'b' ? 'active' : ''}`}
              onClick={() => setTurn('b')}
            >
              Black to move
            </button>
          </div>
          <button className="mini-btn" onClick={handleStartPos}>
            Start
          </button>
          <button className="mini-btn" onClick={handleClear}>
            Clear
          </button>
          <button className="mini-btn primary" onClick={handleApply}>
            Apply Position
          </button>
        </div>

        {error && <div className="import-error">{error}</div>}
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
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

export default function BoardEditorModal({
  visible,
  initialFen,
  orientation = 'w',
  onClose,
  onStartAnalyzeFen,
  onStartPlayEngineFen,
}) {
  const [grid, setGrid] = useState(() => fenToGrid(initialFen));
  const [turn, setTurn] = useState(() => (initialFen.split(' ')[1] === 'b' ? 'b' : 'w'));
  const [brush, setBrush] = useState('wQ'); // piece key or 'ERASE'
  const [error, setError] = useState('');

  useEffect(() => {
    if (visible) {
      setGrid(fenToGrid(initialFen));
      setTurn(initialFen.split(' ')[1] === 'b' ? 'b' : 'w');
      setError('');
    }
  }, [visible, initialFen]);

  if (!visible) return null;

  const handleSquareClick = (r, f) => {
    setError('');
    setGrid((prev) => {
      const next = prev.map((row) => [...row]);
      if (brush === 'ERASE') {
        next[r][f] = null;
      } else {
        next[r][f] = next[r][f] === brush ? null : brush;
      }
      return next;
    });
  };

  const handleSquareRightClick = (e, r, f) => {
    e.preventDefault();
    setError('');
    setGrid((prev) => {
      const next = prev.map((row) => [...row]);
      next[r][f] = null;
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

  const validateAndBuildFen = () => {
    const fen = gridToFen(grid, turn);
    try {
      new Chess(fen);
      return fen;
    } catch {
      setError('Position must have exactly one White King and one Black King.');
      return null;
    }
  };

  const rowIndices = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const colIndices = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-editor" onClick={(e) => e.stopPropagation()}>
        <div className="import-header">
          <h3>Custom Position Setup</h3>
          <button className="icon-btn" onClick={onClose}>
            &#10005;
          </button>
        </div>
        <p className="editor-hint">
          Select a piece below and click squares to place (right-click to remove).
        </p>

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
            title="Eraser (or right-click any square)"
            onClick={() => setBrush('ERASE')}
          >
            &#10005;
          </button>
        </div>

        <div className="editor-board" onContextMenu={(e) => e.preventDefault()}>
          {rowIndices.map((r) =>
            colIndices.map((f) => {
              const isLight = (r + f) % 2 === 0;
              const pieceKey = grid[r][f];
              return (
                <div
                  key={FILES[f] + RANKS[r]}
                  className={`editor-sq ${isLight ? 'light' : 'dark'}`}
                  onClick={() => handleSquareClick(r, f)}
                  onContextMenu={(e) => handleSquareRightClick(e, r, f)}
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
        </div>

        <div className="editor-start-actions">
          <button
            className="mini-btn primary"
            onClick={() => {
              const fen = validateAndBuildFen();
              if (fen) {
                onStartAnalyzeFen(fen);
                onClose();
              }
            }}
          >
            Analyze Position
          </button>
          <button
            className="mini-btn"
            onClick={() => {
              const fen = validateAndBuildFen();
              if (fen) {
                onStartPlayEngineFen(fen);
                onClose();
              }
            }}
          >
            Play vs Engine
          </button>
        </div>

        {error && <div className="import-error">{error}</div>}
      </div>
    </div>
  );
}

import React, { useState } from 'react';

export default function ImportExportModal({
  visible,
  currentPgn,
  currentFen,
  onClose,
  onOpenEditor,
  onImportPgn,
  onImportFen,
}) {
  const [pgnInput, setPgnInput] = useState('');
  const [fenInput, setFenInput] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  if (!visible) return null;

  const copyText = (label, text) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(label);
      setTimeout(() => setCopied(''), 1500);
    });
  };

  const handleLoadPgn = () => {
    setError('');
    const ok = onImportPgn(pgnInput.trim());
    if (!ok) {
      setError('Could not parse PGN. Paste valid PGN moves (e.g. 1. e4 e5 2. Nf3 Nc6).');
      return;
    }
    setPgnInput('');
    onClose();
  };

  const handleLoadFen = () => {
    setError('');
    const ok = onImportFen(fenInput.trim());
    if (!ok) {
      setError('Invalid FEN string.');
      return;
    }
    setFenInput('');
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-import" onClick={(e) => e.stopPropagation()}>
        <div className="import-header">
          <h3>Import / Export PGN &amp; FEN</h3>
          <button className="icon-btn" onClick={onClose}>
            &#10005;
          </button>
        </div>

        <div className="import-section">
          <div className="import-label-row">
            <span>Current Game PGN</span>
            <button
              className="mini-btn"
              onClick={() => copyText('pgn', currentPgn || '*')}
            >
              {copied === 'pgn' ? 'Copied!' : 'Copy PGN'}
            </button>
          </div>
          <div className="readonly-box">{currentPgn || '*'}</div>
        </div>

        <div className="import-section">
          <div className="import-label-row">
            <span>Current Position FEN</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                className="mini-btn"
                onClick={() => {
                  onClose();
                  onOpenEditor();
                }}
              >
                Edit Board
              </button>
              <button className="mini-btn" onClick={() => copyText('fen', currentFen)}>
                {copied === 'fen' ? 'Copied!' : 'Copy FEN'}
              </button>
            </div>
          </div>
          <div className="readonly-box mono">{currentFen}</div>
        </div>

        <div className="import-section">
          <label className="import-label">Paste PGN to Import</label>
          <textarea
            rows={3}
            value={pgnInput}
            onChange={(e) => setPgnInput(e.target.value)}
            placeholder="Paste PGN from Chess.com or Lichess..."
          />
          <button
            className="mini-btn primary"
            disabled={!pgnInput.trim()}
            onClick={handleLoadPgn}
          >
            Load PGN
          </button>
        </div>

        <div className="import-section">
          <label className="import-label">Paste FEN to Load Position</label>
          <input
            type="text"
            value={fenInput}
            onChange={(e) => setFenInput(e.target.value)}
            placeholder="rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
          />
          <button
            className="mini-btn primary"
            disabled={!fenInput.trim()}
            onClick={handleLoadFen}
          >
            Load FEN
          </button>
        </div>

        {error && <div className="import-error">{error}</div>}
      </div>
    </div>
  );
}

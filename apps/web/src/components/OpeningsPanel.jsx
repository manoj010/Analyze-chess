import React, { useMemo, useState } from 'react';
import { getOpeningKey } from '../storage/progressStorage.js';

export default function OpeningsPanel({
  active,
  ply,
  ecoLoaded,
  ecoError,
  bookMoves,
  allOpenings,
  onPlayBookMove,
  onLoadOpening,
  onStartPractice,
  practice,
  practiceFeedback,
  practiceError,
  completedOpenings,
  onPracticeHint,
  onPracticeRestart,
  onPracticeExit,
}) {
  const [query, setQuery] = useState('');
  const [progressFilter, setProgressFilter] = useState('ALL'); // 'ALL' | 'TODO' | 'DONE'

  const completedCount = useMemo(
    () => Object.keys(completedOpenings || {}).length,
    [completedOpenings]
  );

  const filteredOpenings = useMemo(() => {
    if (!ecoLoaded) return [];
    const q = query.trim().toLowerCase();
    const out = [];
    for (const item of allOpenings) {
      const isDone = Boolean(completedOpenings?.[getOpeningKey(item)]);
      if (progressFilter === 'DONE' && !isDone) continue;
      if (progressFilter === 'TODO' && isDone) continue;
      if (q && !item.searchText.includes(q)) continue;
      out.push(item);
      if (out.length >= 80) break;
    }
    return out;
  }, [ecoLoaded, allOpenings, query, progressFilter, completedOpenings]);

  const isPracticeDone =
    Boolean(practice) && practice.index >= practice.sanMoves.length;

  return (
    <div className={`tab-pane ${active ? 'active' : ''}`}>
      {/* Practice Mode Banner */}
      {practice && (
        <div className="practice-banner">
          <div className="practice-info">
            <strong>
              {practice.opening.name} ({practice.index}/{practice.sanMoves.length})
            </strong>
            <span className={practiceError ? 'error' : ''}>{practiceFeedback}</span>
          </div>
          <div className="practice-actions">
            {isPracticeDone ? (
              <button className="mini-btn primary" onClick={onPracticeRestart}>
                Repractice
              </button>
            ) : (
              <button className="action-btn" onClick={onPracticeHint}>
                Hint
              </button>
            )}
            <button className="action-btn" onClick={onPracticeExit}>
              Exit
            </button>
          </div>
        </div>
      )}

      {/* Next Book Moves (only shown after a move/opening is loaded, and hidden during practice) */}
      {ply > 0 && !practice && (
        <section className="book-moves-section">
          <div className="section-header">
            <span>Next Book Moves</span>
            <span className="section-count">{ecoLoaded ? bookMoves.length : ''}</span>
          </div>
          <div className="book-moves-list">
            {!ecoLoaded ? (
              <div className="pv-empty">Loading book moves...</div>
            ) : bookMoves.length === 0 ? (
              <div className="pv-empty">No named book moves from this position</div>
            ) : (
              bookMoves.map((item) => (
                <div
                  key={item.move.san}
                  className="book-move-item"
                  onClick={() => onPlayBookMove(item.move)}
                >
                  <span className="book-move-san">{item.move.san}</span>
                  <span className="book-move-name">{item.opening.name}</span>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Search & Progress Filter */}
      <section className="openings-search-bar">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search opening (e.g. Sicilian, Italian Game)..."
        />
        <div className="eco-filters">
          <button
            className={`eco-btn ${progressFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => setProgressFilter('ALL')}
          >
            All
          </button>
          <button
            className={`eco-btn ${progressFilter === 'TODO' ? 'active' : ''}`}
            onClick={() => setProgressFilter('TODO')}
          >
            To Do
          </button>
          <button
            className={`eco-btn ${progressFilter === 'DONE' ? 'active' : ''}`}
            onClick={() => setProgressFilter('DONE')}
          >
            Done ({completedCount})
          </button>
        </div>
      </section>

      {/* Openings Directory */}
      <section className="openings-list">
        {ecoError ? (
          <div className="pv-empty">Failed to load openings: {ecoError}</div>
        ) : !ecoLoaded ? (
          <div className="pv-empty">Loading openings...</div>
        ) : filteredOpenings.length === 0 ? (
          <div className="pv-empty">No openings match your filter</div>
        ) : (
          filteredOpenings.map((item, idx) => {
            const isDone = Boolean(completedOpenings?.[getOpeningKey(item)]);
            return (
              <div key={`${item.name}-${idx}`} className="opening-row">
                <div className="opening-row-main" onClick={() => onLoadOpening(item)}>
                  <div className="opening-row-title">
                    {isDone && <span className="done-badge">&#10003; Done</span>}
                    <span className="opening-row-name">{item.name}</span>
                  </div>
                  <div className="opening-row-moves">{item.moves}</div>
                </div>
                <div className="opening-row-actions">
                  <button className="mini-btn" onClick={() => onLoadOpening(item)}>
                    Load
                  </button>
                  <button
                    className={`mini-btn ${isDone ? 'repractice' : 'primary'}`}
                    onClick={() => onStartPractice(item)}
                  >
                    {isDone ? 'Repractice' : 'Practice'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import { getOpeningKey } from '../storage/progressStorage.js';

export default function OpeningsPanel({
  active,
  ply,
  ecoLoaded,
  ecoError,
  bookMoves,
  allOpenings,
  popularOpenings,
  onPlayBookMove,
  onLoadOpening,
  onStartPractice,
  practice,
  practiceFeedback,
  practiceError,
  completedOpenings,
  onExportProgress,
  onImportProgress,
  vsEngine,
  onToggleVsEngine,
  onPracticeHint,
  onPracticeRestart,
  onPracticeExit,
}) {
  const [query, setQuery] = useState('');
  const [progressFilter, setProgressFilter] = useState('POPULAR'); // 'POPULAR' | 'ALL' | 'DONE'
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 50;

  const completedCount = useMemo(
    () =>
      Object.values(completedOpenings || {}).filter((v) => Boolean(v?.completedAt)).length,
    [completedOpenings]
  );

  const allFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const source = progressFilter === 'POPULAR' && !q ? popularOpenings : allOpenings;
    if (source === allOpenings && !ecoLoaded) return [];

    const out = [];
    for (const item of source) {
      const stats = completedOpenings?.[getOpeningKey(item)];
      const isDone = Boolean(stats?.completedAt);
      if (progressFilter === 'DONE' && !isDone) continue;
      if (q && !item.searchText.includes(q)) continue;
      out.push(item);
    }

    // Spaced-repetition sort: surface openings with mistakes first
    if (progressFilter !== 'DONE') {
      out.sort((a, b) => {
        const mA = completedOpenings?.[getOpeningKey(a)]?.mistakes || 0;
        const mB = completedOpenings?.[getOpeningKey(b)]?.mistakes || 0;
        if (mA !== mB) return mB - mA;
        return 0;
      });
    }
    return out;
  }, [ecoLoaded, allOpenings, popularOpenings, query, progressFilter, completedOpenings]);

  const totalPages = Math.max(1, Math.ceil(allFiltered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = allFiltered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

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
            {isPracticeDone && (
              <>
                <button
                  className={`mini-btn ${vsEngine ? 'primary' : ''}`}
                  title="Continue playing against Stockfish"
                  onClick={() => onToggleVsEngine(!vsEngine)}
                >
                  {vsEngine ? 'vs Engine: ON' : 'vs Engine'}
                </button>
                <button className="mini-btn primary" onClick={onPracticeRestart}>
                  Repractice
                </button>
              </>
            )}
            <button className="action-btn" onClick={onPracticeExit}>
              Exit
            </button>
          </div>
        </div>
      )}

      {/* Next Book Moves */}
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

      {/* Search & Filter */}
      <section className="openings-search-bar">
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
          placeholder="Search 12,000+ openings (e.g. Sicilian, Italian)..."
        />
        <div className="eco-filters">
          <button
            className={`eco-btn ${progressFilter === 'POPULAR' ? 'active' : ''}`}
            onClick={() => {
              setProgressFilter('POPULAR');
              setPage(0);
            }}
          >
            Popular
          </button>
          <button
            className={`eco-btn ${progressFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => {
              setProgressFilter('ALL');
              setPage(0);
            }}
          >
            All {ecoLoaded ? `(${allOpenings.length})` : ''}
          </button>
          <button
            className={`eco-btn ${progressFilter === 'DONE' ? 'active' : ''}`}
            onClick={() => {
              setProgressFilter('DONE');
              setPage(0);
            }}
          >
            Done ({completedCount})
          </button>
        </div>
      </section>

      {/* Openings Directory */}
      <section className="openings-list">
        {ecoError && progressFilter !== 'POPULAR' ? (
          <div className="pv-empty">Failed to load openings: {ecoError}</div>
        ) : !ecoLoaded && progressFilter !== 'POPULAR' ? (
          <div className="pv-empty">Loading openings...</div>
        ) : pageItems.length === 0 ? (
          <div className="pv-empty">No openings match your filter</div>
        ) : (
          pageItems.map((item, idx) => {
            const stats = completedOpenings?.[getOpeningKey(item)];
            const isDone = Boolean(stats?.completedAt);
            const mistakes = stats?.mistakes || 0;
            return (
              <div key={`${item.name}-${idx}`} className="opening-row">
                <div className="opening-row-main" onClick={() => onLoadOpening(item)}>
                  <div className="opening-row-title">
                    {isDone && <span className="done-badge">&#10003; Done</span>}
                    {item.difficulty && (
                      <span className={`diff-badge ${item.difficulty.toLowerCase()}`}>
                        {item.difficulty}
                      </span>
                    )}
                    {mistakes > 0 && (
                      <span className="mistake-badge">
                        {mistakes} {mistakes === 1 ? 'miss' : 'misses'}
                      </span>
                    )}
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

      {/* Pagination & Progress Backup Bar */}
      <div className="pagination-bar">
        {allFiltered.length > PAGE_SIZE ? (
          <>
            <button
              className="mini-btn"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              &lt; Prev
            </button>
            <span className="pagination-info">
              Page {safePage + 1} / {totalPages}
            </span>
            <button
              className="mini-btn"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            >
              Next &gt;
            </button>
          </>
        ) : (
          <div className="backup-actions">
            <button className="mini-btn" onClick={onExportProgress}>
              Export Progress
            </button>
            <label className="mini-btn" style={{ cursor: 'pointer' }}>
              Import
              <input
                type="file"
                accept="application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportProgress(file);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
}

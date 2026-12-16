import React, { useEffect, useRef, useState } from 'react';
import { CHESS_PIECES } from '@shared/pieces.js';
import { formatShortEval, scoreToWhitePercent } from '@shared/uci.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareToCoords(sq, orientation) {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? rankIdx : 7 - rankIdx;
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

function buildArrowGeometry(fromSq, toSq, orientation) {
  const from = squareToCoords(fromSq, orientation);
  const to = squareToCoords(toSq, orientation);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return null;

  const ux = dx / len;
  const uy = dy / len;
  const headLen = 34;
  const headWidth = 34;
  const startOffset = 14;
  const endOffset = 10;

  const sx = from.x + ux * startOffset;
  const sy = from.y + uy * startOffset;
  const ex = to.x - ux * (endOffset + headLen * 0.75);
  const ey = to.y - uy * (endOffset + headLen * 0.75);
  const tipX = to.x - ux * endOffset;
  const tipY = to.y - uy * endOffset;

  const px = -uy;
  const py = ux;

  return {
    sx,
    sy,
    ex,
    ey,
    points: `${tipX},${tipY} ${ex + (px * headWidth) / 2},${ey + (py * headWidth) / 2} ${
      ex - (px * headWidth) / 2
    },${ey - (py * headWidth) / 2}`,
  };
}

export default function BoardStage({
  chess,
  orientation,
  lastMove,
  selectedSquare,
  legalTargets,
  onSelectSquare,
  onTryMove,
  topLine,
  hoveredPvMove,
  hintMove,
  analysisEnabled,
  showArrows,
  hideEvalBar,
  isPracticing,
  canShowHint,
  practiceError,
  practiceErrorMessage,
  onPracticeHint,
  activeOpeningNotes,
  onDismissNotes,
  pendingPromotion,
  onResolvePromotion,
}) {
  const boardRef = useRef(null);
  const dragRef = useRef(null);
  const rightDragRef = useRef(null);
  const onSelectRef = useRef(onSelectSquare);
  const onTryMoveRef = useRef(onTryMove);
  onSelectRef.current = onSelectSquare;
  onTryMoveRef.current = onTryMove;
  const [dragGhost, setDragGhost] = useState(null);
  const [userHighlights, setUserHighlights] = useState(() => new Set());
  const [userArrows, setUserArrows] = useState([]);

  // Clear custom user drawings when position changes
  const curFen = chess.fen();
  useEffect(() => {
    setUserHighlights(new Set());
    setUserArrows([]);
  }, [curFen]);

  const orderedRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const orderedFiles = orientation === 'w' ? FILES : [...FILES].reverse();
  const board = chess.board();
  const inCheckColor = chess.inCheck() ? chess.turn() : null;

  let checkSq = null;
  if (inCheckColor) {
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = board[r][f];
        if (p && p.type === 'k' && p.color === inCheckColor) {
          checkSq = FILES[f] + RANKS[r];
        }
      }
    }
  }

  // Eval bar calculation
  let whitePct = 50;
  let evalLabel = '0.0';
  let whiteWinning = true;
  if (topLine) {
    whitePct = scoreToWhitePercent(topLine.scoreType, topLine.scoreValue);
    evalLabel = formatShortEval(topLine.scoreType, topLine.scoreValue);
    whiteWinning =
      topLine.scoreType === 'mate' ? topLine.scoreValue > 0 : topLine.scoreValue >= 0;
  }

  useEffect(() => {
    const onPointerMove = (e) => {
      const d = dragRef.current;
      if (!d || d.isTargetClick) return;
      const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
      if (!d.moved && dist > 5) {
        d.moved = true;
      }
      if (d.moved) {
        setDragGhost({
          svg: d.svg,
          size: d.size,
          x: e.clientX,
          y: e.clientY,
          from: d.from,
        });
      }
    };

    const onPointerUp = (e) => {
      if (e.button === 2 && rightDragRef.current) {
        const startSq = rightDragRef.current;
        rightDragRef.current = null;
        const targetEl = document.elementFromPoint(e.clientX, e.clientY)?.closest('.square');
        const targetSq = targetEl?.dataset.square;
        if (!targetSq) return;

        if (targetSq === startSq) {
          setUserHighlights((prev) => {
            const next = new Set(prev);
            if (next.has(targetSq)) next.delete(targetSq);
            else next.add(targetSq);
            return next;
          });
        } else {
          setUserArrows((prev) => {
            const exists = prev.some((a) => a.from === startSq && a.to === targetSq);
            if (exists) {
              return prev.filter((a) => !(a.from === startSq && a.to === targetSq));
            }
            return [...prev, { from: startSq, to: targetSq }];
          });
        }
        return;
      }

      const d = dragRef.current;
      if (!d) return;
      dragRef.current = null;
      setDragGhost(null);

      if (d.isTargetClick) {
        onSelectRef.current(d.from);
        return;
      }

      if (d.moved) {
        const targetEl = document.elementFromPoint(e.clientX, e.clientY)?.closest('.square');
        const targetSq = targetEl?.dataset.square;
        if (targetSq && targetSq !== d.from) {
          onTryMoveRef.current(d.from, targetSq);
        }
      } else if (d.wasSelected) {
        onSelectRef.current(null);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const handlePointerDown = (e, sqName) => {
    if (e.button === 2) {
      rightDragRef.current = sqName;
      return;
    }
    if (e.button !== 0 || pendingPromotion) return;

    // Left-click clears custom user drawings
    if (userHighlights.size > 0) setUserHighlights(new Set());
    if (userArrows.length > 0) setUserArrows([]);

    if (selectedSquare && legalTargets.some((m) => m.to === sqName)) {
      dragRef.current = {
        from: sqName,
        isTargetClick: true,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
      };
      return;
    }

    const piece = chess.get(sqName);
    if (!piece || piece.color !== chess.turn()) {
      onSelectSquare(null);
      return;
    }

    const wasSelected = selectedSquare === sqName;
    onSelectSquare(sqName);

    const sqEl = e.currentTarget;
    const rect = sqEl.getBoundingClientRect();
    const key = piece.color + piece.type.toUpperCase();

    dragRef.current = {
      from: sqName,
      wasSelected,
      svg: CHESS_PIECES[key],
      size: rect.width * 0.88,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
  };

  // Arrows (suppress Stockfish arrows during opening practice so only Hint appears)
  const arrows = [];
  if (showArrows && analysisEnabled && !isPracticing && !hideEvalBar && topLine?.firstMove) {
    arrows.push({
      key: 'best',
      geom: buildArrowGeometry(topLine.firstMove.from, topLine.firstMove.to, orientation),
      color: 'rgba(129, 182, 76, 0.88)',
      width: 18,
    });
  }
  if (
    showArrows &&
    analysisEnabled &&
    !isPracticing &&
    !hideEvalBar &&
    hoveredPvMove &&
    (!topLine?.firstMove ||
      hoveredPvMove.from !== topLine.firstMove.from ||
      hoveredPvMove.to !== topLine.firstMove.to)
  ) {
    arrows.push({
      key: 'hover',
      geom: buildArrowGeometry(hoveredPvMove.from, hoveredPvMove.to, orientation),
      color: 'rgba(91, 168, 224, 0.78)',
      width: 14,
    });
  }
  if (hintMove) {
    arrows.push({
      key: 'hint',
      geom: buildArrowGeometry(hintMove.from, hintMove.to, orientation),
      color: 'rgba(246, 200, 68, 0.92)',
      width: 16,
    });
  }
  for (const ua of userArrows) {
    arrows.push({
      key: `user-${ua.from}-${ua.to}`,
      geom: buildArrowGeometry(ua.from, ua.to, orientation),
      color: 'rgba(235, 132, 46, 0.85)',
      width: 16,
    });
  }

  return (
    <main className={`board-stage ${activeOpeningNotes ? 'has-notes' : ''}`}>
      <div className="board-column">
        {/* Opening Ideas Card at top matching board width */}
        {activeOpeningNotes && (
          <div className="board-notes-card">
            <div className="board-notes-header">
              <span className="notes-title">
                &#128161; Opening Ideas — {activeOpeningNotes.name}
              </span>
              <button
                className="icon-btn"
                title="Dismiss"
                onClick={onDismissNotes}
              >
                &#10005;
              </button>
            </div>
            <p className="notes-body">{activeOpeningNotes.notes}</p>
          </div>
        )}

        <div className="board-wrapper">
        {/* Evaluation Bar (hidden in Play with Engine mode) */}
        {!hideEvalBar && (
          <div className="eval-bar" title="Evaluation (White perspective)">
            <div
              className="eval-fill-top"
              style={{
                backgroundColor: orientation === 'w' ? '#383531' : '#f0f0f0',
                height: orientation === 'w' ? `${100 - whitePct}%` : `${whitePct}%`,
              }}
            />
            <div
              className="eval-fill-bottom"
              style={{
                backgroundColor: orientation === 'w' ? '#f0f0f0' : '#383531',
              }}
            />
            <span
              className={`eval-score-label ${
                orientation === 'w'
                  ? whiteWinning
                    ? 'at-bottom on-light'
                    : 'at-top on-dark'
                  : whiteWinning
                  ? 'at-top on-light'
                  : 'at-bottom on-dark'
              }`}
            >
              {evalLabel}
            </span>
          </div>
        )}

        {/* Chessboard */}
        <div
          className="board-container"
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="chessboard" ref={boardRef}>
            {orderedRanks.map((rank, rowIdx) =>
              orderedFiles.map((file, colIdx) => {
                const sqName = file + rank;
                const fileIdx = FILES.indexOf(file);
                const rankIdx = RANKS.indexOf(rank);
                const isLight = (fileIdx + rankIdx) % 2 === 0;
                const piece = board[rankIdx][fileIdx];
                const isLast = lastMove.from === sqName || lastMove.to === sqName;
                const isSelected = selectedSquare === sqName;
                const isUserHighlight = userHighlights.has(sqName);
                const isTarget = legalTargets.some((m) => m.to === sqName);

                return (
                  <div
                    key={sqName}
                    data-square={sqName}
                    className={`square ${isLight ? 'light' : 'dark'} ${
                      isLast ? 'last-move' : ''
                    } ${isSelected ? 'selected' : ''} ${
                      isUserHighlight ? 'user-highlight' : ''
                    } ${checkSq === sqName ? 'in-check' : ''}`}
                    onPointerDown={(e) => handlePointerDown(e, sqName)}
                  >
                    {colIdx === 0 && <span className="coord-rank">{rank}</span>}
                    {rowIdx === 7 && <span className="coord-file">{file}</span>}

                    {piece && (
                      <div
                        className={`piece ${
                          dragGhost?.from === sqName ? 'dragging-origin' : ''
                        }`}
                        dangerouslySetInnerHTML={{
                          __html: CHESS_PIECES[piece.color + piece.type.toUpperCase()],
                        }}
                      />
                    )}

                    {isTarget && (
                      <div className={piece ? 'legal-ring' : 'legal-dot'} />
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* SVG Arrow Overlay */}
          <svg className="arrow-overlay" viewBox="0 0 800 800" preserveAspectRatio="none">
            {arrows.map(
              (a) =>
                a.geom && (
                  <g key={a.key}>
                    <line
                      x1={a.geom.sx}
                      y1={a.geom.sy}
                      x2={a.geom.ex}
                      y2={a.geom.ey}
                      stroke={a.color}
                      strokeWidth={a.width}
                      strokeLinecap="round"
                    />
                    <polygon points={a.geom.points} fill={a.color} />
                  </g>
                )
            )}
          </svg>

          {/* Prominent Wrong-Move Toast in Practice Mode */}
          {practiceError && practiceErrorMessage && (
            <div className="board-error-toast" key={practiceErrorMessage}>
              &#9888; {practiceErrorMessage}
            </div>
          )}

          {/* Pawn Promotion Picker */}
          {pendingPromotion && (
            <div className="promotion-overlay">
              <div className="promotion-dialog">
                {['q', 'r', 'b', 'n'].map((p) => (
                  <button
                    key={p}
                    className="promotion-choice"
                    onClick={() => onResolvePromotion(p)}
                    dangerouslySetInnerHTML={{
                      __html: CHESS_PIECES[pendingPromotion.color + p.toUpperCase()],
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bulb Hint Button on the right side of the board */}
        {canShowHint && (
          <div className="board-side-tools">
            <button
              className={`board-hint-btn ${practiceError ? 'pulse' : ''}`}
              title="Show Hint"
              onClick={onPracticeHint}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z"
                  fill="currentColor"
                />
              </svg>
            </button>
          </div>
        )}
      </div>
      </div>

      {/* Floating Drag Ghost */}
      {dragGhost && (
        <div
          className="drag-ghost"
          style={{
            width: `${dragGhost.size}px`,
            height: `${dragGhost.size}px`,
            left: `${dragGhost.x}px`,
            top: `${dragGhost.y}px`,
          }}
          dangerouslySetInnerHTML={{ __html: dragGhost.svg }}
        />
      )}
    </main>
  );
}

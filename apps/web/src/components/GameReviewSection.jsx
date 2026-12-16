import React from 'react';
import { scoreToWhitePercent } from '@shared/uci.js';

export default function GameReviewSection({
  reviewState,
  currentNodeId,
  onJumpToNode,
}) {
  if (!reviewState) return null;

  const { running, progress, total, whiteAccuracy, blackAccuracy, points, counts } =
    reviewState;

  const width = 360;
  const height = 74;

  const coords = points.map((pt, i) => {
    const x = points.length <= 1 ? width / 2 : (i / (points.length - 1)) * width;
    const pct = scoreToWhitePercent(pt.scoreType, pt.scoreValue);
    const y = ((100 - pct) / 100) * height;
    return { x, y, pt };
  });

  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPoints =
    coords.length > 0
      ? `0,${height} ${polylinePoints} ${coords[coords.length - 1].x.toFixed(1)},${height}`
      : '';

  return (
    <section className="review-box">
      <div className="review-header">
        <strong>Game Review</strong>
        {running ? (
          <span className="review-progress">
            Analyzing {progress}/{total}...
          </span>
        ) : (
          <div className="accuracy-pills">
            <span className="acc-pill white">W: {whiteAccuracy}%</span>
            <span className="acc-pill black">B: {blackAccuracy}%</span>
          </div>
        )}
      </div>

      {coords.length > 1 && (
        <svg className="eval-graph" viewBox={`0 0 ${width} ${height}`}>
          <rect x="0" y="0" width={width} height={height} fill="#1d1b18" />
          <line
            x1="0"
            y1={height / 2}
            x2={width}
            y2={height / 2}
            stroke="#44403a"
            strokeDasharray="3 3"
          />
          <polygon points={areaPoints} fill="rgba(240, 240, 240, 0.22)" />
          <polyline
            points={polylinePoints}
            fill="none"
            stroke="#e8e6e3"
            strokeWidth="1.8"
          />
          {coords.map((c) => {
            const isCurrent = c.pt.nodeId === currentNodeId;
            let dotColor = '#e8e6e3';
            if (c.pt.tag === 'Blunder') dotColor = '#e05252';
            else if (c.pt.tag === 'Mistake') dotColor = '#e69138';
            else if (c.pt.tag === 'Inaccuracy') dotColor = '#f0c342';
            else if (c.pt.tag === 'Best') dotColor = '#81b64c';

            return (
              <circle
                key={c.pt.nodeId}
                cx={c.x}
                cy={c.y}
                r={isCurrent ? 4.5 : 2.8}
                fill={dotColor}
                stroke={isCurrent ? '#fff' : 'none'}
                strokeWidth={1.5}
                style={{ cursor: 'pointer' }}
                onClick={() => onJumpToNode(c.pt.nodeId)}
              />
            );
          })}
        </svg>
      )}

      {!running && counts && (
        <div className="review-counts">
          <span className="tag-best">Best {counts.Best}</span>
          <span className="tag-inacc">Inacc {counts.Inaccuracy}</span>
          <span className="tag-mistake">Mistake {counts.Mistake}</span>
          <span className="tag-blunder">Blunder {counts.Blunder}</span>
        </div>
      )}
    </section>
  );
}

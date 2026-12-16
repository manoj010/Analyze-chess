// Shared UCI parsing, evaluation math, and PV formatting utilities

export function parseUciInfoLine(line, activeFenTurn = 'w') {
  if (!line || !line.includes(' pv ')) return null;

  const tokens = line.split(/\s+/);
  let depth = null;
  let seldepth = null;
  let multipv = 1;
  let scoreType = null;
  let scoreValue = null;
  let nps = null;
  let pv = [];

  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'depth' && i + 1 < tokens.length) {
      depth = parseInt(tokens[++i], 10);
    } else if (t === 'seldepth' && i + 1 < tokens.length) {
      seldepth = parseInt(tokens[++i], 10);
    } else if (t === 'multipv' && i + 1 < tokens.length) {
      multipv = parseInt(tokens[++i], 10);
    } else if (t === 'nps' && i + 1 < tokens.length) {
      nps = parseInt(tokens[++i], 10);
    } else if (t === 'score' && i + 2 < tokens.length) {
      const kind = tokens[++i];
      const raw = parseInt(tokens[++i], 10);
      if (kind === 'cp' || kind === 'mate') {
        scoreType = kind;
        // UCI reports score from side-to-move's perspective; normalize to White's perspective.
        scoreValue = activeFenTurn === 'b' ? -raw : raw;
      }
    } else if (t === 'pv') {
      pv = tokens.slice(i + 1);
      break;
    }
  }

  if (depth === null || scoreType === null || pv.length === 0) {
    return null;
  }

  return { depth, seldepth, multipv, scoreType, scoreValue, nps, pv };
}

export function formatScore(scoreType, scoreValue) {
  if (scoreType === 'mate') {
    const sign = scoreValue > 0 ? '+' : '-';
    return `${sign}M${Math.abs(scoreValue)}`;
  }
  const pawns = scoreValue / 100;
  const sign = pawns > 0 ? '+' : '';
  return `${sign}${pawns.toFixed(2)}`;
}

export function formatShortEval(scoreType, scoreValue) {
  if (scoreType === 'mate') {
    return `M${Math.abs(scoreValue)}`;
  }
  return Math.abs(scoreValue / 100).toFixed(1);
}

export function scoreToWhitePercent(scoreType, scoreValue) {
  if (scoreType === 'mate') {
    return scoreValue > 0 ? 100 : 0;
  }
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.004 * scoreValue)) - 1);
  return Math.max(4, Math.min(96, pct));
}

export function convertPvUciToSan(ChessCtor, fen, pvUci) {
  const temp = new ChessCtor(fen);
  const parts = [];
  let firstMove = null;

  for (let i = 0; i < pvUci.length; i++) {
    const uci = pvUci[i];
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;

    const moveNumber = temp.moveNumber();
    const turn = temp.turn();
    let moveObj;
    try {
      moveObj = temp.move({ from, to, promotion });
    } catch {
      break;
    }
    if (!moveObj) break;

    if (i === 0) {
      firstMove = { from: moveObj.from, to: moveObj.to, promotion };
    }

    if (turn === 'w') {
      parts.push(`${moveNumber}. ${moveObj.san}`);
    } else if (i === 0) {
      parts.push(`${moveNumber}... ${moveObj.san}`);
    } else {
      parts.push(moveObj.san);
    }
  }

  return { text: parts.join(' '), firstMove };
}

// Shared opening helpers (FEN normalization, SAN parsing, detection, book moves)

export function posKeyFromFen(fen) {
  return fen.split(' ').slice(0, 4).join(' ');
}

export function parseSanMovesFromPgnText(movesText) {
  if (!movesText) return [];
  return movesText
    .replace(/\d+\.+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((tok) => tok && tok !== '*');
}

export function detectOpeningForHistory(ecoByPos, history, ply) {
  if (!ecoByPos || ecoByPos.size === 0) return null;
  for (let i = ply; i >= 1; i--) {
    const key = posKeyFromFen(history[i].fen);
    const match = ecoByPos.get(key);
    if (match) return match;
  }
  return null;
}

export function findNextBookMoves(ChessCtor, fen, ecoByPos) {
  if (!ecoByPos || ecoByPos.size === 0) return [];
  const chess = new ChessCtor(fen);
  const legal = chess.moves({ verbose: true });
  const matches = [];

  for (const m of legal) {
    chess.move(m);
    const key = posKeyFromFen(chess.fen());
    const found = ecoByPos.get(key);
    chess.undo();
    if (found) {
      matches.push({ move: m, opening: found });
    }
  }
  return matches;
}

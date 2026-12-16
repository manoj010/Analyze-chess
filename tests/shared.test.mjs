import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';

import {
  parseUciInfoLine,
  formatScore,
  formatShortEval,
  scoreToWhitePercent,
  convertPvUciToSan,
} from '../packages/shared/uci.js';
import {
  posKeyFromFen,
  parseSanMovesFromPgnText,
  detectOpeningForHistory,
  findNextBookMoves,
} from '../packages/shared/openings.js';
import {
  createRootTree,
  addMoveToTree,
  getPathToNode,
  getMainlinePath,
  getNextMainNodeId,
  getLastMainNodeId,
  serializeTreeToPgn,
} from '../packages/shared/moveTree.js';

test('parseUciInfoLine normalizes score to White perspective', () => {
  const line = 'info depth 18 seldepth 24 multipv 2 score cp 45 nodes 1000 pv e7e5 g1f3';
  const whiteTurn = parseUciInfoLine(line, 'w');
  assert.equal(whiteTurn.depth, 18);
  assert.equal(whiteTurn.multipv, 2);
  assert.equal(whiteTurn.scoreType, 'cp');
  assert.equal(whiteTurn.scoreValue, 45);
  assert.deepEqual(whiteTurn.pv, ['e7e5', 'g1f3']);

  const blackTurn = parseUciInfoLine(line, 'b');
  assert.equal(blackTurn.scoreValue, -45);
});

test('formatScore and scoreToWhitePercent handle cp and mate', () => {
  assert.equal(formatScore('cp', 125), '+1.25');
  assert.equal(formatScore('cp', -50), '-0.50');
  assert.equal(formatScore('mate', 3), '+M3');
  assert.equal(formatScore('mate', -2), '-M2');
  assert.equal(formatShortEval('mate', -4), 'M4');
  assert.equal(scoreToWhitePercent('mate', 1), 100);
  assert.equal(scoreToWhitePercent('mate', -1), 0);
  assert.equal(scoreToWhitePercent('cp', 0), 50);
});

test('convertPvUciToSan formats move numbers and extracts firstMove', () => {
  const c = new Chess();
  const { text, firstMove } = convertPvUciToSan(Chess, c.fen(), ['e2e4', 'e7e5', 'g1f3']);
  assert.equal(text, '1. e4 e5 2. Nf3');
  assert.deepEqual(firstMove, { from: 'e2', to: 'e4', promotion: undefined });
});

test('openings helpers parse SAN, detect opening, and find next book moves', () => {
  assert.deepEqual(parseSanMovesFromPgnText('1. e4 e5 2. Nf3 Nc6'), ['e4', 'e5', 'Nf3', 'Nc6']);

  const c = new Chess();
  c.move('e4');
  const e4Fen = c.fen();
  const ecoMap = new Map([[posKeyFromFen(e4Fen), { name: "King's Pawn Game", moves: '1. e4' }]]);

  const detected = detectOpeningForHistory(ecoMap, [{ fen: new Chess().fen() }, { fen: e4Fen }], 1);
  assert.equal(detected.name, "King's Pawn Game");

  const nextBook = findNextBookMoves(Chess, new Chess().fen(), ecoMap);
  assert.equal(nextBook.length, 1);
  assert.equal(nextBook[0].move.san, 'e4');
});

test('moveTree supports branching variations and PGN headers', () => {
  const c = new Chess();
  let tree = createRootTree(c.fen());
  const m1 = c.move('e4');
  let res = addMoveToTree(tree, 'root', m1, c.fen());
  tree = res.tree;
  const e4Id = res.nodeId;

  const m2 = c.move('e5');
  res = addMoveToTree(tree, e4Id, m2, c.fen());
  tree = res.tree;

  // Branch at e4 with c5
  const cVar = new Chess(tree.nodes[e4Id].fen);
  const mVar = cVar.move('c5');
  res = addMoveToTree(tree, e4Id, mVar, cVar.fen());
  tree = res.tree;

  assert.equal(getMainlinePath(tree).length, 3);
  assert.equal(getPathToNode(tree, res.nodeId).length, 3);
  assert.equal(getNextMainNodeId(tree, 'root'), e4Id);
  assert.ok(getLastMainNodeId(tree, 'root') !== 'root');

  const pgn = serializeTreeToPgn(tree, { result: '1-0', white: 'Alice', black: 'Bob' });
  assert.match(pgn, /\[White "Alice"\]/);
  assert.match(pgn, /\[Result "1-0"\]/);
  assert.match(pgn, /1\. e4 e5 \(1\.\.\. c5\) 1-0/);
});

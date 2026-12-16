// Shared Move Tree utilities supporting nested variations and PGN serialization

export function createRootTree(initialFen) {
  const rootId = 'root';
  return {
    rootId,
    nodes: {
      [rootId]: {
        id: rootId,
        parentId: null,
        fen: initialFen,
        san: null,
        from: null,
        to: null,
        ply: 0,
        children: [],
      },
    },
  };
}

export function addMoveToTree(tree, parentId, moveObj, nextFen) {
  const parent = tree.nodes[parentId];
  if (!parent) return { tree, nodeId: parentId };

  // Reuse existing child if same move already exists
  for (const childId of parent.children) {
    const child = tree.nodes[childId];
    if (
      child &&
      child.from === moveObj.from &&
      child.to === moveObj.to &&
      child.san === moveObj.san
    ) {
      return { tree, nodeId: childId };
    }
  }

  const newId = `n_${Object.keys(tree.nodes).length}_${Date.now().toString(36)}`;
  const newNode = {
    id: newId,
    parentId,
    fen: nextFen,
    san: moveObj.san,
    from: moveObj.from,
    to: moveObj.to,
    ply: parent.ply + 1,
    children: [],
  };

  return {
    tree: {
      ...tree,
      nodes: {
        ...tree.nodes,
        [parentId]: {
          ...parent,
          children: [...parent.children, newId],
        },
        [newId]: newNode,
      },
    },
    nodeId: newId,
  };
}

export function getPathToNode(tree, nodeId) {
  const path = [];
  let cur = tree.nodes[nodeId];
  while (cur) {
    path.push(cur);
    cur = cur.parentId ? tree.nodes[cur.parentId] : null;
  }
  return path.reverse();
}

export function getMainlinePath(tree) {
  const path = [];
  let cur = tree.nodes[tree.rootId];
  while (cur) {
    path.push(cur);
    if (!cur.children || cur.children.length === 0) break;
    cur = tree.nodes[cur.children[0]];
  }
  return path;
}

export function getNextMainNodeId(tree, nodeId) {
  const node = tree.nodes[nodeId];
  if (!node || !node.children || node.children.length === 0) return null;
  return node.children[0];
}

export function getLastMainNodeId(tree, startId) {
  let cur = tree.nodes[startId];
  if (!cur) return tree.rootId;
  while (cur.children && cur.children.length > 0) {
    cur = tree.nodes[cur.children[0]];
  }
  return cur.id;
}

export function serializeTreeToPgn(tree, options = {}) {
  const serializeFrom = (nodeId, forceMoveNum = false) => {
    const node = tree.nodes[nodeId];
    if (!node || !node.children || node.children.length === 0) return '';

    const parts = [];
    const mainChild = tree.nodes[node.children[0]];
    const moveNum = Math.ceil(mainChild.ply / 2);
    const isWhite = mainChild.ply % 2 === 1;

    if (isWhite) {
      parts.push(`${moveNum}. ${mainChild.san}`);
    } else if (forceMoveNum || node.id === tree.rootId) {
      parts.push(`${moveNum}... ${mainChild.san}`);
    } else {
      parts.push(mainChild.san);
    }

    // Side variations at this branch point
    for (let i = 1; i < node.children.length; i++) {
      const varChild = tree.nodes[node.children[i]];
      const vNum = Math.ceil(varChild.ply / 2);
      const vIsWhite = varChild.ply % 2 === 1;
      const prefix = vIsWhite ? `${vNum}. ` : `${vNum}... `;
      const rest = serializeFrom(varChild.id, false);
      parts.push(`(${prefix}${varChild.san}${rest ? ' ' + rest : ''})`);
    }

    const tail = serializeFrom(mainChild.id, node.children.length > 1);
    if (tail) parts.push(tail);
    return parts.join(' ');
  };

  const movesText = serializeFrom(tree.rootId, true);
  const result = options.result || '*';
  const rootFen = tree.nodes[tree.rootId]?.fen;
  const standardStart = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const headers = [
    `[Event "${options.event || 'Analyze-Chess Game'}"]`,
    `[Site "Analyze-Chess"]`,
    `[White "${options.white || 'White'}"]`,
    `[Black "${options.black || 'Black'}"]`,
    `[Result "${result}"]`,
  ];
  if (rootFen && rootFen !== standardStart) {
    headers.push('[SetUp "1"]');
    headers.push(`[FEN "${rootFen}"]`);
  }

  return `${headers.join('\n')}\n\n${movesText ? `${movesText} ${result}` : result}`;
}

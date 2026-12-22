// Map: grid of nodes and directed edges between grid neighbours.
// Plain ES module, no randomness, no clock, no browser APIs.

export function createMap({ cols, rows, block }) {
  const nodes = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      nodes.push({ id: r * cols + c, x: c * block, y: r * block });
    }
  }
  const edges = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = r * cols + c;
      if (c + 1 < cols) {
        const to = id + 1;
        edges.push({ from: id, to, len: block });
        edges.push({ from: to, to: id, len: block });
      }
      if (r + 1 < rows) {
        const to = id + cols;
        edges.push({ from: id, to, len: block });
        edges.push({ from: to, to: id, len: block });
      }
    }
  }
  return { cols, rows, block, nodes, edges };
}

export function route(map, fromId, toId) {
  const { cols, rows } = map;
  if (fromId === toId) return [fromId];
  const prev = new Int32Array(cols * rows).fill(-1);
  prev[fromId] = fromId;
  const queue = [fromId];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur === toId) break;
    const r = Math.floor(cur / cols);
    const c = cur % cols;
    const neighbours = [];
    if (c > 0) neighbours.push(cur - 1);
    if (c + 1 < cols) neighbours.push(cur + 1);
    if (r > 0) neighbours.push(cur - cols);
    if (r + 1 < rows) neighbours.push(cur + cols);
    for (const n of neighbours) {
      if (prev[n] === -1) {
        prev[n] = cur;
        queue.push(n);
      }
    }
  }
  if (prev[toId] === -1) return [];
  const path = [];
  for (let n = toId; n !== fromId; n = prev[n]) path.push(n);
  path.push(fromId);
  path.reverse();
  return path;
}
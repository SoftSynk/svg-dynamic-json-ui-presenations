/**
 * Find the longest-path rank of each vertex in a directed acyclic graph.
 * @param {Iterable<string>} ids Unique vertex IDs in document order.
 * @param {Iterable<{source: string, target: string}>} edges
 * @returns {{ranks: Map<string, number>, error: null} | {ranks: null, error: string}}
 */
export function rankRelationships(ids, edges) {
  const vertices = new Map();
  for (const id of ids) vertices.set(id, { id, pending: 0, rank: 0, targets: [] });
  for (const { source, target } of edges) {
    const from = vertices.get(source);
    const to = vertices.get(target);
    if (!from || !to) return { ranks: null, error: 'missing relationship endpoint' };
    from.targets.push(to);
    to.pending++;
  }

  const ready = [...vertices.values()].filter(vertex => vertex.pending === 0);
  const ranks = new Map();
  for (let index = 0; index < ready.length; index++) {
    const { id, rank, targets } = ready[index];
    ranks.set(id, rank);
    for (const target of targets) {
      target.rank = Math.max(target.rank, rank + 1);
      if (--target.pending === 0) ready.push(target);
    }
  }
  if (ready.length !== vertices.size) return { ranks: null, error: 'cycle detected' };
  return { ranks, error: null };
}

/** @param {string} source @param {string} target @param {string} [label] */
export function relationshipLabel(source, target, label) {
  return `${source} → ${target}${label ? ` (${label})` : ''}`;
}

// Traffic lights for every crossing (owner: w2).
// Plain ES module - no randomness, no clock, no browser APIs.
export const ALL_RED = 3;
export function lightPhase(nodeId, t, cycle) {
  const half = cycle / 2, local = (t + (nodeId * 7) % cycle) % cycle;
  return { h: local < half - ALL_RED, v: local >= half && local < cycle - ALL_RED };
}
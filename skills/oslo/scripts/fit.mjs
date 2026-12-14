// Reference fit score: 100 × match × (0.5 + 0.5 × readiness) × reach. Each input 0–1.
export function fit({ match, readiness, reach }) {
  const c = x => Math.max(0, Math.min(1, Number(x) || 0));
  return Math.round(100 * c(match) * (0.5 + 0.5 * c(readiness)) * c(reach));
}
// readiness: sells? weekly rhythm? recent? (weights from oslo.config.yaml)
export function readiness({ sells, tenorDays, daysSinceLastTrade }, w = { sells: 0.5, tenor: 0.3, recency: 0.2 }) {
  const tenor = tenorDays ? Math.max(0, 1 - Math.abs(tenorDays - 7) / 21) : 0;
  const recency = daysSinceLastTrade == null ? 0 : Math.max(0, 1 - daysSinceLastTrade / 30);
  return w.sells * (sells ? 1 : 0) + w.tenor * tenor + w.recency * recency;
}

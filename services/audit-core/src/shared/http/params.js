export function toInt(v, def) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

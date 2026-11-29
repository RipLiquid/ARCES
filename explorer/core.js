/* Shared calculation-free display helpers. Usable in the browser and Node tests. */
(function (root) {
  "use strict";
  const valid = value => typeof value === "number" && Number.isFinite(value);
  function valueFor(cell, layer, index) {
    if (layer === "trend") return valid(cell.slope) ? cell.slope : null;
    if (layer === "coverage") return cell.completeYears;
    return valid(cell.annual[index]) ? cell.annual[index] : null;
  }
  function domain(data, layer) {
    if (layer === "coverage") return [0, data.years.length];
    const values = data.cells.flatMap(cell => layer === "trend" ? [cell.slope] : cell.annual).filter(valid);
    if (!values.length) return layer === "trend" ? [-1, 1] : [0, 1];
    if (layer === "trend") {
      const limit = Math.max(0.5, Math.ceil(Math.max(...values.map(Math.abs)) * 2) / 2);
      return [-limit, limit];
    }
    return [Math.floor(Math.min(...values) / 5) * 5, Math.max(Math.ceil(Math.max(...values) / 5) * 5, 5)];
  }
  const palettes = {
    temperature: [[109, 110, 234], [75, 183, 211], [126, 211, 180], [242, 202, 110], [237, 113, 84]],
    trend: [[79, 158, 226], [216, 228, 233], [240, 125, 89]],
    coverage: [[64, 79, 98], [100, 146, 255]],
  };
  function color(value, range, layer) {
    if (!valid(value)) return "#7b8794";
    const stops = palettes[layer];
    const t = Math.max(0, Math.min(1, (value - range[0]) / (range[1] - range[0] || 1))) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(t));
    return "rgb(" + stops[i].map((a, j) => Math.round(a + (stops[i + 1][j] - a) * (t - i))).join(",") + ")";
  }
  function distance(a, b) {
    const rad = Math.PI / 180;
    const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h))));
  }
  function nearest(cells, point) {
    return cells.reduce((best, cell) => !best || distance(cell, point) < distance(best, point) ? cell : best, null);
  }
  const api = {valid, valueFor, domain, color, distance, nearest,
    includesZero: cell => valid(cell.lower) && valid(cell.upper) && cell.lower <= 0 && cell.upper >= 0};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ARCES = api;
})(typeof window === "undefined" ? globalThis : window);

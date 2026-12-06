/* Shared climate explorer helpers, usable in the browser and Node tests. */
(function (root) {
  "use strict";
  const valid = value => typeof value === "number" && Number.isFinite(value);
  const referenceStart = 1995;
  const referenceEnd = 2024;
  const referenceLabel = `${referenceStart}–${referenceEnd}`;

  function referenceMean(years, annual) {
    const first = years.indexOf(referenceStart);
    if (first < 0) return null;
    let total = 0;
    for (let year = referenceStart; year <= referenceEnd; year++) {
      const index = first + year - referenceStart;
      if (years[index] !== year || !valid(annual[index])) return null;
      total += annual[index];
    }
    return total / (referenceEnd - referenceStart + 1);
  }

  function valueFor(cell, layer, index) {
    if (layer === "trend") return valid(cell.slope) ? cell.slope : null;
    if (layer === "coverage") return cell.completeYears;
    const temperature = cell.annual[index];
    if (!valid(temperature)) return null;
    if (layer === "anomaly") return valid(cell.referenceMean) ? temperature - cell.referenceMean : null;
    return temperature;
  }
  function domain(data, layer) {
    if (layer === "coverage") return [0, data.years.length];
    if (layer === "anomaly") {
      let largest = 0;
      for (const cell of data.cells) {
        for (let index = 0; index < data.years.length; index++) {
          const value = valueFor(cell, layer, index);
          if (valid(value)) largest = Math.max(largest, Math.abs(value));
        }
      }
      const limit = Math.max(1, Math.ceil(largest));
      return [-limit, limit];
    }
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
    anomaly: [[55, 115, 245], [215, 224, 233], [235, 94, 51]],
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
  function annualCsv(cell, years) {
    const header = "cell_id,latitude,longitude,year,complete,annual_mean_c,reference_start_year,reference_end_year,reference_mean_c,anomaly_c";
    const rows = years.map((year, index) => [
      cell.id, cell.lat, cell.lon, year, valid(cell.annual[index]), cell.annual[index] ?? "",
      referenceStart, referenceEnd, cell.referenceMean ?? "", valueFor(cell, "anomaly", index) ?? "",
    ].join(","));
    return [header, ...rows].join("\r\n") + "\r\n";
  }
  const api = {valid, referenceLabel, referenceMean, valueFor, annualCsv, domain, color, distance, nearest,
    includesZero: cell => valid(cell.lower) && valid(cell.upper) && cell.lower <= 0 && cell.upper >= 0};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ARCES = api;
})(typeof window === "undefined" ? globalThis : window);

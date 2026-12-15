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
  const ontarioPlaces = [
    ["Toronto",43.65,-79.38], ["Ottawa",45.42,-75.70], ["Hamilton",43.26,-79.87],
    ["London",42.98,-81.25], ["Windsor",42.31,-83.04], ["Kingston",44.23,-76.49],
    ["Sudbury",46.49,-80.99], ["North Bay",46.31,-79.46], ["Sault Ste. Marie",46.52,-84.35],
    ["Thunder Bay",48.38,-89.25], ["Timmins",48.48,-81.33], ["Kenora",49.77,-94.49],
    ["Moosonee",51.27,-80.65], ["Sioux Lookout",50.10,-91.92], ["Fort Severn",55.98,-87.63],
    // Additional communities from Natural Earth 1:10m Populated Places, v5.1.2.
    ["Attawapiskat",52.9166,-82.4333], ["Atikokan",48.7504,-91.6166],
    ["Barrie",44.3838,-79.7], ["Belleville",44.1667,-77.3833],
    ["Brockville",44.5893,-75.6953], ["Cat Lake",51.717,-91.8],
    ["Chapleau",47.8337,-83.4], ["Cochrane",49.067,-81.0166],
    ["Cornwall",45.0171,-74.7333], ["Deer Lake",52.617,-94.0666],
    ["Dryden",49.7833,-92.8333], ["Geraldton",49.7224,-86.9419],
    ["Hearst",49.7005,-83.6666], ["Kapuskasing",49.4167,-82.4333],
    ["Kitchener",43.45,-80.5], ["Little Current",45.967,-81.9333],
    ["Marathon",48.7504,-86.3667], ["Nipigon",49.017,-88.25],
    ["Owen Sound",44.5652,-80.9447], ["Parry Sound",45.3337,-80.033],
    ["Peterborough",44.3,-78.3333], ["Red Lake",51.0337,-93.8333],
    ["Sarnia",42.9666,-82.4], ["Wawa",48.0004,-84.7833],
  ].map(([name, lat, lon]) => ({name, lat, lon}));

  const places = [
    ...ontarioPlaces.map(({name, lat, lon}) => [name, lat, lon]),
    ["Winnipeg",49.90,-97.14], ["Montréal",45.50,-73.57], ["Detroit",42.33,-83.05],
    ["Chicago",41.88,-87.63], ["Minneapolis",44.98,-93.27], ["Québec",46.81,-71.21],
  ];

  function findPoint(cells, request) {
    const query = request.trim();
    const cell = cells.find(entry => entry.id === query);
    if (cell) return {cell, query: cell.id, distanceKm: 0};
    const place = places.find(([name]) => name.toLowerCase() === query.toLowerCase());
    const pair = query.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    const point = place ? {lat: place[1], lon: place[2]} : pair ? {lat: Number(pair[1]), lon: Number(pair[2])} : null;
    if (!point || Math.abs(point.lat) > 90 || Math.abs(point.lon) > 180) return null;
    const match = nearest(cells, point);
    return match ? {cell: match, query: place ? place[0] : query, distanceKm: distance(match, point)} : null;
  }

  function distance(a, b) {
    const rad = Math.PI / 180;
    const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h))));
  }
  function nearest(cells, point) {
    return cells.reduce((best, cell) => !best || distance(cell, point) < distance(best, point) ? cell : best, null);
  }
  function placeContext(cell) {
    const place = nearest(ontarioPlaces, cell);
    const distanceKm = distance(place, cell);
    // Broad geographic context for cells far from a named community. The cutoff
    // describes latitude, with no implication about administrative boundaries.
    const area = cell.lat >= 50 ? "Northern Ontario" : "Ontario";
    return {
      title: distanceKm <= 75 ? `Near ${place.name}` : area,
      distanceLabel: `About ${Math.round(distanceKm)} km from ${place.name}`,
    };
  }

  function annualCsv(cell, years) {
    const header = "cell_id,latitude,longitude,year,complete,annual_mean_c,reference_start_year,reference_end_year,reference_mean_c,anomaly_c";
    const rows = years.map((year, index) => [
      cell.id, cell.lat, cell.lon, year, valid(cell.annual[index]), cell.annual[index] ?? "",
      referenceStart, referenceEnd, cell.referenceMean ?? "", valueFor(cell, "anomaly", index) ?? "",
    ].join(","));
    return [header, ...rows].join("\r\n") + "\r\n";
  }
  const api = {valid, referenceLabel, referenceMean, valueFor, annualCsv, domain, color, distance, nearest, places, findPoint, placeContext,
    includesZero: cell => valid(cell.lower) && valid(cell.upper) && cell.lower <= 0 && cell.upper >= 0};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ARCES = api;
})(typeof window === "undefined" ? globalThis : window);

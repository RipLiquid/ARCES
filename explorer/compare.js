/* Offline comparison controls and reproducible export. */
(() => {
  "use strict";
  const D = window.ARCES_DATA;
  const C = window.ARCES_COMPARE;
  const climate = window.ARCES;
  const get = id => document.getElementById(id);
  const display = value => value === null ? "—" : value.toFixed(2);
  const pointText = cell => `${cell.id} · ${cell.lat.toFixed(3)}°, ${cell.lon.toFixed(3)}°`;
  const rangeKeys = ["from", "to", "split"];
  const locations = ["a", "b"];
  let result;
  let {state, warning} = C.readState(D, location.search);
  let matches = Object.fromEntries(locations.map(key => [key, climate.findPoint(D.cells, state[key])]));

  function addOption(element, value) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    element.append(option);
  }

  function row(label, values) {
    const item = document.createElement("tr");
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = label;
    item.append(heading);
    for (const value of values) {
      const td = document.createElement("td");
      td.textContent = value;
      item.append(td);
    }
    return item;
  }

  for (const year of D.years) {
    for (const key of rangeKeys) addOption(get(key), year);
  }
  for (const [name] of climate.places) addOption(get("locations"), name);
  const hasLink = Boolean(location.search);
  for (const [index, key] of locations.entries()) {
    const preset = ["Toronto", "Ottawa"][index];
    const match = climate.findPoint(D.cells, preset);
    if (!hasLink && match?.cell.id === state[key]) matches[key] = match;
    get("location-" + key).value = matches[key].query;
  }
  for (const key of [...rangeKeys, "metric"]) get(key).value = state[key];

  function render() {
    result = C.comparison(D, state, climate.referenceMean);
    for (const key of locations) {
      const match = matches[key];
      get("match-" + key).textContent = pointText(match.cell) +
        (match.query !== match.cell.id ? ` · ${match.distanceKm.toFixed(1)} km from ${match.query}` : "");
      const link = get("map-" + key);
      link.textContent = "Grid " + match.cell.id;
      link.href = "index.html?" + new URLSearchParams({cell: match.cell.id, layer: state.metric});
    }
    const label = state.metric === "anomaly" ? "Annual anomaly (°C)" : "Annual mean (°C)";
    get("comparison-unit").textContent = state.metric === "anomaly"
      ? `${label} · each centre’s ${climate.referenceLabel} reference` : label;
    window.drawARCESComparison(get("compare-chart"), result.rows, label, state.split);

    const {early, late, difference} = result.periods;
    const period = (label, window) => row(label, [
      `${window.years.length} / ${window.expected}`, ...["a", "b", "difference"].map(key => window.complete ? display(window[key]) : "—"),
    ]);
    get("period-table").replaceChildren(
      period(`${state.from}–${state.split}`, early),
      period(`${state.split + 1}–${state.to}`, late),
      row("Later minus earlier", ["", display(difference?.a ?? null), display(difference?.b ?? null), display(difference ? difference.b - difference.a : null)]),
    );
    get("annual-table").replaceChildren(...result.rows.map(entry => row(entry.year, ["a", "b", "difference"].map(key => display(entry[key])))));
    const link = new URL(location.href);
    link.search = C.shareState(D, state);
    link.hash = "";
    get("share-url").value = link.href;
  }

  get("compare-form").addEventListener("submit", event => {
    event.preventDefault();
    const selected = Object.fromEntries(locations.map(key => [key, climate.findPoint(D.cells, get("location-" + key).value)]));
    if (!selected.a || !selected.b) {
      get("compare-status").textContent = "Choose a listed place, a grid ID, or latitude and longitude separated by a comma.";
      return;
    }
    const updated = {a: selected.a.cell.id, b: selected.b.cell.id, metric: get("metric").value};
    for (const key of rangeKeys) updated[key] = Number(get(key).value);
    if (!C.validState(D, updated)) {
      get("compare-status").textContent = "Choose a first period ending before the final year and on or after the first year.";
      return;
    }
    state = updated;
    matches = selected;
    render();
    get("compare-status").textContent = "Comparison updated.";
    get("copy-status").textContent = "";
  });

  function download(content, name, type) {
    const url = URL.createObjectURL(new Blob([content], {type}));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  get("copy-url").onclick = async () => {
    try {
      await navigator.clipboard.writeText(get("share-url").value);
      get("copy-status").textContent = "Link copied.";
    } catch {
      get("share-url").select();
      get("copy-status").textContent = "Link selected. Use your browser’s copy command.";
    }
  };
  get("csv").onclick = () => download(C.exportRows(result, state.split), "comparison.csv", "text/csv");
  get("json").onclick = () => download(JSON.stringify({
    ...C.exportAnalysis(D, state, result),
    location_search: locations.map(key => ({requested: matches[key].query, distance_km: matches[key].distanceKm})),
  }, null, 2) + "\n", "analysis.json", "application/json");
  render();
  get("compare-status").textContent = warning;
})();

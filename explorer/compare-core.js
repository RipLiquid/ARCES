/* Research comparison calculations. Also loaded by the offline Node tests. */
(function (root) {
  "use strict";

  const finite = value => typeof value === "number" && Number.isFinite(value);
  const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

  function pairYears(years, first, second, from, to) {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from > to) {
      throw new RangeError("Choose a valid year range.");
    }
    return years.flatMap((year, index) => {
      if (year < from || year > to) return [];
      const a = finite(first[index]) ? first[index] : null;
      const b = finite(second[index]) ? second[index] : null;
      return [{year, a, b, difference: a === null || b === null ? null : b - a}];
    });
  }

  function pairedSummary(rows) {
    const paired = rows.filter(row => row.difference !== null);
    return {
      a: mean(paired.map(row => row.a)),
      b: mean(paired.map(row => row.b)),
      difference: mean(paired.map(row => row.difference)),
      years: paired.map(row => row.year),
    };
  }

  function periodSummary(rows, split) {
    if (!Number.isInteger(split)) throw new RangeError("Choose the last year of the first period.");
    const result = {early: null, late: null, difference: null};
    const windows = {early: rows.filter(row => row.year <= split), late: rows.filter(row => row.year > split)};
    for (const [name, window] of Object.entries(windows)) {
      const summary = pairedSummary(window);
      result[name] = {
        ...summary,
        expected: window.length,
        complete: window.length > 0 && summary.years.length === window.length,
      };
    }
    if (result.early.complete && result.late.complete) {
      result.difference = {a: result.late.a - result.early.a, b: result.late.b - result.early.b};
    }
    return result;
  }

  const stateKeys = ["a", "b", "from", "to", "split", "metric"];
  const datasetId = data => data.sourceHashes["annual.csv"];

  function defaults(data) {
    return {
      a: data.cells.find(cell => cell.id === "268_161")?.id ?? data.cells[0].id,
      b: data.cells.find(cell => cell.id === "270_167")?.id ?? data.cells.at(-1).id,
      from: data.years[0],
      to: data.years.at(-1),
      split: data.years[Math.floor((data.years.length - 1) / 2)],
      metric: "temperature",
    };
  }

  function validState(data, state) {
    return ["a", "b"].every(key => data.cells.some(cell => cell.id === state[key]))
      && ["from", "to", "split"].every(key => data.years.includes(state[key]))
      && state.from <= state.split && state.split < state.to
      && ["temperature", "anomaly"].includes(state.metric);
  }

  function shareState(data, state) {
    if (!validState(data, state)) throw new RangeError("Invalid comparison settings.");
    return new URLSearchParams([
      ["data", datasetId(data)], ...stateKeys.map(key => [key, String(state[key])]),
    ]).toString();
  }

  function readState(data, search) {
    const params = new URLSearchParams(search);
    if (![...params].length) return {state: defaults(data), warning: ""};
    const state = Object.fromEntries(stateKeys.map(key => [
      key, ["from", "to", "split"].includes(key) ? Number(params.get(key)) : params.get(key),
    ]));
    const valid = params.get("data") === datasetId(data)
      && [...params.keys()].length === stateKeys.length + 1
      && validState(data, state);
    return valid ? {state, warning: ""} : {
      state: defaults(data),
      warning: "This link uses unavailable data or settings. Default selections are shown.",
    };
  }

  function comparison(data, state, referenceMean) {
    if (!validState(data, state)) throw new RangeError("Invalid comparison settings.");
    const a = data.cells.find(cell => cell.id === state.a);
    const b = data.cells.find(cell => cell.id === state.b);
    const references = [a, b].map(cell => referenceMean(data.years, cell.annual));
    const series = [a, b].map((cell, i) => state.metric === "anomaly"
      ? cell.annual.map(value => finite(value) && finite(references[i]) ? value - references[i] : null)
      : cell.annual);
    const rows = pairYears(data.years, ...series, state.from, state.to);
    const paired = pairedSummary(rows);
    const periods = periodSummary(rows, state.split);
    return {a, b, rows, paired, periods, references};
  }

  function exportRows(result, split) {
    const header = "year,period,cell_a,cell_b,a_c,b_c,difference_b_minus_a_c";
    const rows = result.rows.map(({year, a, b, difference}) => [
      year, year <= split ? "early" : "late", result.a.id, result.b.id, a ?? "", b ?? "", difference ?? "",
    ].join(","));
    return [header, ...rows].join("\r\n") + "\r\n";
  }

  function exportAnalysis(data, state, result) {
    const points = [result.a, result.b].map((cell, i) => ({
      id: cell.id, latitude: cell.lat, longitude: cell.lon, reference_mean_c: result.references[i],
    }));
    return {
      analysis_schema_version: 1,
      dataset_id: datasetId(data),
      source_doi: "10.5067/AP1B0BA5PD2K",
      arces_source_version: data.metadata.software_version,
      source_hashes: data.sourceHashes,
      settings: state,
      points,
      anomaly_reference_years: [1995, 2024],
      pairing: "Use only years with a value at both centres. Period changes require both complete windows.",
      period_change: "Later mean minus earlier mean, with equal weight per selected annual mean.",
      paired: result.paired,
      periods: result.periods,
    };
  }

  const api = {
    pairYears, pairedSummary, periodSummary, datasetId, defaults, validState, shareState, readState,
    comparison, exportRows, exportAnalysis,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ARCES_COMPARE = api;
})(typeof window === "undefined" ? globalThis : window);

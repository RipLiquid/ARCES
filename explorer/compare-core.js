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

  const api = {pairYears, pairedSummary, periodSummary, datasetId, defaults, validState, shareState, readState};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ARCES_COMPARE = api;
})(typeof window === "undefined" ? globalThis : window);

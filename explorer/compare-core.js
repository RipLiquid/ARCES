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

  const api = {pairYears, pairedSummary, periodSummary};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ARCES_COMPARE = api;
})(typeof window === "undefined" ? globalThis : window);

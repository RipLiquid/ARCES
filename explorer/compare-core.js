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

  const api = {pairYears, pairedSummary};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ARCES_COMPARE = api;
})(typeof window === "undefined" ? globalThis : window);

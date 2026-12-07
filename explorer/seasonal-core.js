/* Baseline and coverage arithmetic for seasonal analysis. */
(function (root) {
  "use strict";
  const seasons = ["annual", "winter", "spring", "summer", "fall"];

  function baseline(years, values, first, last) {
    if (!Number.isInteger(first) || !Number.isInteger(last) || last < first) {
      throw new RangeError("Choose an ordered reference period.");
    }
    const expected = last - first + 1;
    let count = 0, sum = 0;
    for (const [index, year] of years.entries()) {
      const value = values[index];
      if (year >= first && year <= last && Number.isFinite(value)) {
        count++;
        sum += value;
      }
    }
    return {mean: count === expected ? sum / count : null, count, expected};
  }

  function seasonalRows(data, cell, season, first, last) {
    const values = cell.seasons[season];
    const reference = baseline(data.years, values, first, last);
    const rows = data.years.map((year, index) => ({
      year,
      temperature: values[index],
      anomaly: reference.mean === null || values[index] === null ? null : values[index] - reference.mean,
    }));
    return {reference, rows};
  }

  const api = {seasons, baseline, seasonalRows};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ARCES_SEASONS = api;
})(typeof window === "undefined" ? globalThis : window);

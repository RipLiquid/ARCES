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

  function validate(data) {
    if (data?.schema_version !== 1 || data.variable !== "T2M"
        || typeof data.monthly_sha256 !== "string" || !/^[a-f0-9]{64}$/.test(data.monthly_sha256)
        || !Array.isArray(data.years) || data.years.length < 1 || data.years.length > 200
        || !data.years.every((year, index) => Number.isInteger(year) && year >= 1583
          && year <= 9999 && year === data.years[0] + index)
        || !Array.isArray(data.cells) || !data.cells.length || data.cells.length > 5000 || data.cells.length * data.years.length > 100000) {
      throw new TypeError("This is not an ARCES seasonal package with a valid year range.");
    }
    const ids = new Set();
    for (const cell of data.cells) {
      if (!cell || typeof cell.id !== "string" || !/^(point|[0-9]{1,12}_[0-9]{1,12})$/.test(cell.id)
          || ids.has(cell.id) || !Number.isFinite(cell.lat) || Math.abs(cell.lat) > 90
          || !Number.isFinite(cell.lon) || Math.abs(cell.lon) > 180
          || !seasons.every(season => Array.isArray(cell.seasons?.[season])
            && cell.seasons[season].length === data.years.length
            && cell.seasons[season].every(value => value === null || (Number.isFinite(value) && value >= -273.15 && value <= 1000)))) {
        throw new TypeError("A grid centre or its seasonal values are invalid.");
      }
      ids.add(cell.id);
    }
    return data;
  }

  const api = {seasons, baseline, seasonalRows, validate};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ARCES_SEASONS = api;
})(typeof window === "undefined" ? globalThis : window);

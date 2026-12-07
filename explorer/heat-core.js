/* Historical threshold comparisons grouped by the source calendar year. */
(function (root) {
  "use strict";
  const dayMs = 24 * 60 * 60 * 1000;
  const thresholdValid = value => Number.isFinite(value) && value >= -80 && value <= 65;

  function heatYear(site, year, threshold) {
    if (!thresholdValid(threshold)) throw new RangeError("Choose a threshold between −80 and 65 °C.");
    const first = Date.UTC(year, 0, 1);
    const count = (Date.UTC(year + 1, 0, 1) - first) / dayMs;
    let valid = 0, hot = 0, streak = 0, longest = 0;
    for (let i = 0; i < count; i++) {
      const date = new Date(first + i * dayMs).toISOString().slice(0, 10);
      const value = site.daily[date];
      if (Number.isFinite(value)) valid++;
      if (Number.isFinite(value) && value > threshold) {
        hot++;
        longest = Math.max(longest, ++streak);
      } else {
        streak = 0;
      }
    }
    return {year, hotDays: valid ? hot : null, longest: valid ? longest : null, valid, expected: count};
  }

  function validate(data) {
    if (data?.schema_version !== 1 || !["station_daily", "merra2_grid"].includes(data.source?.kind)
        || !Array.isArray(data.years) || !data.years.length || data.years.length > 100
        || !data.years.every((year, i) => Number.isInteger(year) && year >= 1583
          && year <= 9999 && year === data.years[0] + i)
        || !Array.isArray(data.sites) || !data.sites.length || data.sites.length > 1000) {
      throw new TypeError("Expected an ARCES daily temperature package.");
    }
    const ids = new Set();
    let total = 0;
    const first = data.years[0];
    const last = data.years.at(-1);
    for (const site of data.sites) {
      if (!site || typeof site.id !== "string" || !/^(?:[0-9]{1,12}_[0-9]{1,12}|[0-9A-Z]{7})$/.test(site.id)
          || ids.has(site.id) || typeof site.name !== "string" || site.name.length > 100
          || !Number.isFinite(site.lat) || Math.abs(site.lat) > 90
          || !Number.isFinite(site.lon) || Math.abs(site.lon) > 180
          || !site.daily || typeof site.daily !== "object" || Array.isArray(site.daily)) {
        throw new TypeError("Invalid station or daily grid data.");
      }
      ids.add(site.id);
      for (const [key, value] of Object.entries(site.daily)) {
        const year = Number(key.slice(0, 4));
        const day = Date.parse(key + "T00:00:00Z");
        if (++total > 300000 || !/^\d{4}-\d{2}-\d{2}$/.test(key) || year < first || year > last
            || !Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== key
            || (value !== null && (!Number.isFinite(value) || value < -273.15 || value > 1000))) {
          throw new TypeError("Invalid day or temperature in the package.");
        }
      }
    }
    if (!total) throw new TypeError("The package has no daily records.");
    return data;
  }

  function dailyCsv(site, year, threshold, kind) {
    const first = Date.UTC(year, 0, 1);
    const count = (Date.UTC(year + 1, 0, 1) - first) / dayMs;
    const rows = ["location_id,latitude,longitude,source_kind,date,threshold_c,maximum_c,above_threshold"];
    for (let i = 0; i < count; i++) {
      const day = new Date(first + i * dayMs).toISOString().slice(0, 10);
      const value = site.daily[day];
      rows.push([site.id, site.lat, site.lon, kind, day, threshold, value ?? "",
        Number.isFinite(value) ? value > threshold : ""].join(","));
    }
    return rows.join("\r\n") + "\r\n";
  }

  const api = {heatYear, thresholdValid, validate, dailyCsv};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ARCES_HEAT_CORE = api;
})(typeof window === "undefined" ? globalThis : window);

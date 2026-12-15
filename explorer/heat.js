(() => {
  "use strict";
  const H = window.ARCES_HEAT_CORE;
  const bundled = H.validate(window.ARCES_HEAT);
  const get = id => document.getElementById(id);
  const L = window.L;
  let data = bundled;
  let shown;
  let threshold = 30;

  const map = L.map("heat-map", {minZoom: 2, maxZoom: 9, preferCanvas: true});
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution('Map: <a href="https://www.naturalearthdata.com/">Natural Earth</a> · <a href="https://leafletjs.com/">Leaflet</a>');
  const land = L.geoJSON(window.ARCES_BASEMAP.land, {interactive: false, style: {weight: .8, fillOpacity: 1}}).addTo(map);
  const lakes = L.geoJSON(window.ARCES_BASEMAP.lakes, {interactive: false, style: {weight: .8, fillOpacity: 1}}).addTo(map);
  const outline = L.geoJSON(window.ARCES_DATA.boundary, {interactive: false, style: {color: "#6492ff", weight: 1.2, fill: false}}).addTo(map);
  function applyOled(enabled) {
    land.setStyle({color: enabled ? "#303030" : "#435055", fillColor: enabled ? "#000" : "#263338"});
    lakes.setStyle({color: enabled ? "#242424" : "#354951", fillColor: enabled ? "#000" : "#101a21"});
  }
  applyOled(document.documentElement.classList.contains("oled"));
  document.addEventListener("arces-themechange", event => applyOled(event.detail));
  const marks = L.layerGroup().addTo(map);
  const markers = new Map();
  const fills = ["#b0c8e6", "#ffc868", "#f99458", "#e96b64"];

  function option(value, label) {
    const result = document.createElement("option");
    result.value = value;
    result.textContent = label;
    return result;
  }

  function setData(next) {
    data = next;
    const grid = data.source.kind === "merra2_grid";
    get("heat-source").textContent = grid ? "NASA MERRA-2 grid centres · source UTC dates" : "ECCC station observations · station local dates";
    get("heat-site").replaceChildren(...data.sites.map(site => option(site.id, site.name)));
    get("heat-year").replaceChildren(...data.years.map(year => option(year, year)));
    get("heat-year").value = data.years.at(-1);
    marks.clearLayers();
    markers.clear();
    for (const site of data.sites) {
      const marker = L.circleMarker([site.lat, site.lon], {radius: 7, bubblingMouseEvents: false}).addTo(marks);
      marker.on("click", () => {
        get("heat-site").value = site.id;
        render();
      });
      markers.set(site.id, marker);
    }
    const bounds = L.latLngBounds(data.sites.map(site => [site.lat, site.lon]));
    map.fitBounds(data === bundled ? outline.getBounds() : bounds, {padding: [24, 24], maxZoom: 7});
    render();
  }

  function resultText(value, result) {
    return value === null ? "—" : (result.valid < result.expected ? "≥" : "") + value;
  }

  function render() {
    const id = get("heat-site").value;
    const year = Number(get("heat-year").value);
    const metric = get("heat-metric").value;
    const site = data.sites.find(entry => entry.id === id);
    if (!site || !data.years.includes(year) || !["hotDays", "longest"].includes(metric)) return;

    for (const entry of data.sites) {
      const summary = H.heatYear(entry, year, threshold);
      const value = summary[metric];
      const color = value === null ? "#7a8798" : fills[value === 0 ? 0 : value < 5 ? 1 : value < 15 ? 2 : 3];
      const marker = markers.get(entry.id);
      const selected = id === entry.id;
      marker.setStyle({color: selected ? "#ffffff" : "#283647", weight: selected ? 2.2 : 1.4, fillColor: color,
        fillOpacity: .95, dashArray: summary.valid < summary.expected ? "3 3" : null}).setRadius(selected ? 9 : 7);
      const label = document.createElement("span");
      label.textContent = `${entry.name} · ${resultText(value, summary)} days · ${summary.valid}/${summary.expected} valid`;
      if (marker.getTooltip()) marker.setTooltipContent(label);
      else marker.bindTooltip(label);
    }

    const rows = data.years.map(value => H.heatYear(site, value, threshold));
    shown = {site, year, threshold, rows};
    get("heat-site-label").textContent = `${site.name} · ${site.lat.toFixed(3)}°, ${site.lon.toFixed(3)}° · daily maximum above ${threshold} °C`;
    window.drawARCESComparison(get("compare-chart"), rows.map(row => ({
      year: row.year, a: row.hotDays, b: row.longest,
    })), "Annual hot days and longest hot spell in days", null);
    get("heat-rows").replaceChildren(...rows.map(row => {
      const tr = document.createElement("tr");
      const values = [row.year, `${row.valid} / ${row.expected}`, resultText(row.hotDays, row), resultText(row.longest, row)];
      for (const [index, value] of values.entries()) {
        const td = document.createElement(index ? "td" : "th");
        if (!index) td.scope = "row";
        td.textContent = value;
        tr.append(td);
      }
      return tr;
    }));
  }

  get("heat-form").onsubmit = event => {
    event.preventDefault();
    const value = get("heat-threshold").valueAsNumber;
    if (!H.thresholdValid(value)) {
      get("heat-status").textContent = "Choose a threshold between −80 and 65 °C.";
      return;
    }
    threshold = value;
    render();
    get("heat-status").textContent = "Heat results updated.";
  };
  function download(content, name, type) {
    const url = URL.createObjectURL(new Blob([content], {type}));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  get("heat-daily-csv").onclick = () => download(
    H.dailyCsv(shown.site, shown.year, shown.threshold, data.source.kind),
    `arces-heat-${shown.site.id}-${shown.year}.csv`, "text/csv");
  get("heat-annual-json").onclick = () => {
    const {site, rows, threshold} = shown;
    const manifest = {
      schema_version: 1,
      source: data.source,
      input_sha256: data.input_sha256 ?? null,
      point: {id: site.id, name: site.name, lat: site.lat, lon: site.lon},
      threshold_c: threshold,
      threshold_comparison: "daily maximum strictly greater than threshold",
      missing_day_rule: "Missing days break a spell. Incomplete annual counts are minimums.",
      years: rows,
    };
    download(JSON.stringify(manifest, null, 2) + "\n", `arces-heat-${site.id}.json`, "application/json");
  };
  const fileInput = get("heat-file");
  let revision = 0;
  fileInput.onchange = async () => {
    const request = ++revision;
    const file = fileInput.files[0];
    if (!file) return;
    try {
      if (file.size > 16 * 1024 * 1024) throw new RangeError("Daily data exceed 16 MiB.");
      const next = H.validate(JSON.parse(await file.text()));
      if (request !== revision) return;
      setData(next);
      get("heat-file-status").textContent = "Local daily records loaded.";
    } catch {
      if (request === revision) get("heat-file-status").textContent =
        "Choose a valid ARCES daily JSON package of at most 16 MiB.";
    }
  };
  get("heat-reset").onclick = () => {
    revision++;
    fileInput.value = "";
    setData(bundled);
    get("heat-file-status").textContent = "Station example restored.";
  };
  setData(bundled);
})();

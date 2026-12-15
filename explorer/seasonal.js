(() => {
  "use strict";
  const S = window.ARCES_SEASONS;
  const C = window.ARCES;
  const bundled = S.validate(window.ARCES_SEASONAL);
  const standardReference = {first: 1991, last: 2020};
  const get = id => document.getElementById(id);
  const input = get("season-upload");
  let data = bundled;
  let shown;
  let generation = 0;

  function setData(next) {
    data = next;
    const matches = new Map();
    for (const place of ["Toronto", "Ottawa", "Thunder Bay", "Windsor", "Kenora"]) {
      const match = C.findPoint(data.cells, place);
      if (match.distanceKm <= 100) matches.set(match.cell.id, place + " area");
    }
    const options = data.cells.map(cell => {
      const option = document.createElement("option");
      option.value = cell.id;
      const name = matches.get(cell.id);
      option.textContent = `${name ? name + " · " : ""}${cell.id} · ${cell.lat.toFixed(3)}°, ${cell.lon.toFixed(3)}°`;
      return option;
    });
    const choices = document.createDocumentFragment();
    for (const option of options) choices.append(option);
    get("season-cell").replaceChildren(choices);
    get("season-cell").value = data.cells.find(cell => cell.id === "268_161")?.id ?? data.cells[0].id;
    const reference = data === bundled ? standardReference : {first: data.years[0], last: data.years.at(-1)};
    get("reference-start").value = reference.first;
    get("reference-end").value = reference.last;
    get("season-source").textContent = (data === bundled ? "Bundled Ontario MERRA-2 grid centres" : "Local seasonal package") +
      ` · ${data.years[0]}–${data.years.at(-1)} · ${data.cells.length} centres`;
    get("season-status").textContent = "";
    render();
  }

  function render() {
    const cell = data.cells.find(item => item.id === get("season-cell").value);
    const first = Number(get("reference-start").value);
    const last = Number(get("reference-end").value);
    const season = get("season").value;
    const metric = get("season-metric").value;
    const rangeValid = Number.isInteger(first) && Number.isInteger(last) && first >= 1583
      && last <= 9999 && first <= last;
    if (!cell || !rangeValid || !S.seasons.includes(season) || !["temperature", "anomaly"].includes(metric)) {
      get("season-status").textContent = "Choose a valid period with the end year on or after the start.";
      return;
    }
    const {reference, rows} = S.seasonalRows(data, cell, season, first, last);
    shown = {first, last, season, cell, reference, rows};
    const value = reference.mean === null ? "reference unavailable" : `${reference.mean.toFixed(2)} °C reference mean`;
    get("season-coverage").textContent = `${first}–${last} · ${reference.count} / ${reference.expected} complete years · ${value}`;
    const label = metric === "anomaly" ? "Temperature anomaly (°C)" : "Seasonal mean (°C)";
    get("season-chart-heading").textContent = label;
    window.drawARCESComparison(get("compare-chart"), rows.map(row => ({year: row.year, a: row[metric], b: null})), label, null);
    get("season-rows").replaceChildren(...rows.map(row => {
      const tr = document.createElement("tr");
      for (const [i, value] of [row.year, row.temperature, row.anomaly].entries()) {
        const td = document.createElement(i ? "td" : "th");
        if (!i) td.scope = "row";
        td.textContent = value === null ? "—" : i ? value.toFixed(2) : value;
        tr.append(td);
      }
      return tr;
    }));
    get("season-status").textContent = reference.mean === null && metric === "anomaly"
      ? "Choose a reference period with all seasons present, or display mean temperatures." : "";
  }

  get("seasonal-form").onsubmit = event => { event.preventDefault(); render(); };
  get("standard-reference").onclick = () => {
    get("reference-start").value = standardReference.first;
    get("reference-end").value = standardReference.last;
    render();
  };
  get("season-download").onclick = () => {
    const {first, last, season, cell, reference, rows} = shown;
    const header = "cell_id,latitude,longitude,season,year,mean_c,reference_start,reference_end,reference_mean_c,anomaly_c,monthly_sha256";
    const lines = rows.map(row => [
      cell.id, cell.lat, cell.lon, season, row.year, row.temperature ?? "", first, last,
      reference.mean ?? "", row.anomaly ?? "", data.monthly_sha256,
    ].join(","));
    const url = URL.createObjectURL(new Blob([[header, ...lines].join("\r\n") + "\r\n"], {type: "text/csv"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = "seasonal-temperatures.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  input.onchange = async () => {
    const attempt = ++generation;
    const file = input.files[0];
    if (!file) return;
    try {
      if (file.size > 16 * 1024 * 1024) throw new RangeError("Choose a seasonal file of at most 16 MiB.");
      const next = S.validate(JSON.parse(await file.text()));
      if (attempt !== generation) return;
      setData(next);
      get("season-upload-status").textContent = "Local results loaded.";
    } catch {
      if (attempt === generation) get("season-upload-status").textContent =
        "Could not load the file. Choose an ARCES seasonal JSON package of at most 16 MiB.";
    }
  };
  get("season-reset").onclick = () => {
    generation++;
    input.value = "";
    setData(bundled);
    get("season-upload-status").textContent = "Ontario results restored.";
  };
  setData(bundled);
})();

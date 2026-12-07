(() => {
  "use strict";
  const get = id => document.getElementById(id);
  const {reports} = window.ARCES_STATIONS;
  const select = get("station-select");
  const format = value => value === null ? "—" : value.toFixed(2);

  for (const report of reports) {
    const option = document.createElement("option");
    option.value = report.station_id;
    option.textContent = `${report.station_name} · ${report.station_id}`;
    select.append(option);
  }

  function row(values, withHeader = false) {
    const tr = document.createElement("tr");
    for (const [index, value] of values.entries()) {
      const header = withHeader && index === 0;
      const column = document.createElement(header ? "th" : "td");
      if (header) column.scope = "row";
      column.textContent = value;
      tr.append(column);
    }
    return tr;
  }

  function current() {
    return reports.find(report => report.station_id === select.value) ?? reports[0];
  }

  function render() {
    const report = current();
    get("station-match").textContent = `Station ${report.station_lat.toFixed(3)}°, ${report.station_lon.toFixed(3)}° · grid ${report.grid_id} at ${report.grid_lat.toFixed(3)}°, ${report.grid_lon.toFixed(3)}° · ${report.distance_km.toFixed(1)} km apart`;
    get("station-grid-link").href = "index.html?" + new URLSearchParams({cell: report.grid_id});
    const {sample} = report;
    get("station-summary").replaceChildren(row([
      `${sample.paired_years} / ${sample.requested_years}`,
      format(sample.mean_bias_c), format(sample.mae_c), format(sample.rmse_c),
    ]));
    get("station-rows").replaceChildren(...report.rows.map(entry => row([
      entry.year, format(entry.station_c), format(entry.grid_c), format(entry.grid_minus_station_c),
    ], true)));
    window.drawARCESComparison(get("compare-chart"), report.rows.map(entry => ({
      year: entry.year, a: entry.station_c, b: entry.grid_c,
    })), "Station and MERRA-2 annual means (°C)", null);
  }

  select.onchange = render;
  get("station-download").onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(current(), null, 2) + "\n"], {type: "application/json"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = "station-validation-" + current().station_id + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  render();
})();

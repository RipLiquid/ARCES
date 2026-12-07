/* Draw the two selected series using one temperature scale. */
(() => {
  "use strict";
  const svgNS = "http://www.w3.org/2000/svg";
  const series = ["a", "b"];

  window.drawARCESComparison = (chart, rows, label, split) => {
    chart.replaceChildren();
    function draw(tag, attrs, value) {
      const item = document.createElementNS(svgNS, tag);
      Object.entries(attrs).forEach(([key, content]) => item.setAttribute(key, content));
      if (value !== undefined) item.textContent = value;
      chart.append(item);
    }
    draw("title", {id: "compare-chart-title"}, label);
    draw("desc", {id: "compare-chart-desc"}, split === null ? "Exact data are in the table." : "Both series use the same scale. The vertical line separates the periods. Exact data are in the table.");
    const values = rows.flatMap(row => series.map(key => row[key])).filter(Number.isFinite);
    if (!values.length) {
      draw("text", {x: 300, y: 110, "text-anchor": "middle"}, "No values in the selected range");
      return;
    }
    const lower = Math.floor(Math.min(...values));
    const upper = Math.max(lower + 1, Math.ceil(Math.max(...values)));
    const first = rows[0].year;
    const last = rows.at(-1).year;
    const x = year => 46 + (year - first) / Math.max(1, last - first) * 532;
    const y = value => 180 - (value - lower) / (upper - lower) * 148;

    for (let step = 0; step <= 4; step++) {
      const value = lower + step * (upper - lower) / 4;
      draw("line", {x1: 46, x2: 578, y1: y(value), y2: y(value), class: "grid"});
      draw("text", {x: 41, y: y(value) + 4, "text-anchor": "end"}, value.toFixed(1));
    }
    if (split !== null && split >= first && split < last) {
      draw("line", {x1: x(split + .5), x2: x(split + .5), y1: 24, y2: 180, class: "period-divider"});
    }

    for (const key of series) {
      let commands = "";
      let previous = null;
      for (const row of rows) {
        if (row[key] === null) {
          previous = null;
          continue;
        }
        commands += `${previous === row.year - 1 ? "L" : "M"}${x(row.year)},${y(row[key])} `;
        previous = row.year;
        draw("circle", {class: "series-" + key, cx: x(row.year), cy: y(row[key]), r: 2.4});
      }
      draw("path", {class: "series-" + key, d: commands});
    }
    draw("text", {x: 46, y: 207}, first);
    draw("text", {x: 578, y: 207, "text-anchor": "end"}, last);
  };
})();

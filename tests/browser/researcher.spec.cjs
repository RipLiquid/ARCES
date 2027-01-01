const {readFile} = require("node:fs/promises");
const {expect, test} = require("@playwright/test");

async function download(page, label) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", {name: label}).click();
  return readFile(await (await pending).path(), "utf8");
}

// Both exports use identifiers and numbers without embedded commas.
function csv(text) {
  const [header, ...lines] = text.trimEnd().split(/\r?\n/);
  const keys = header.split(",");
  return lines.map(line => {
    const fields = line.split(",");
    expect(fields).toHaveLength(keys.length);
    return Object.fromEntries(keys.map((key, index) => [key, fields[index]]));
  });
}

async function navigate(page, name) {
  const nav = page.getByRole("navigation", {name: "Main navigation"});
  const mobile = nav.getByRole("button", {name: "Tools", exact: true});
  if (await mobile.isVisible()) await mobile.click();
  const groups = {"Ontario Regions": "Geography", Canada: "Geography", "Canada Regions": "Geography",
    Seasons: "Climate", "Heat Extremes": "Climate", Stations: "Research", "Case Study": "Research"};
  if (groups[name]) await nav.getByRole("button", {name: groups[name], exact: true}).click();
  await nav.getByRole("link", {name, exact: true}).click();
}

function average(values) {
  return values.reduce((sum, value) => sum + Number(value), 0) / values.length;
}

test("a comparison can be reproduced from a share link and its downloads", async ({page, browser}) => {
  await page.goto("/");
  await navigate(page, "Compare");
  await page.locator("#location-a").fill("Toronto");
  await page.locator("#location-b").fill("Ottawa");
  await page.getByLabel("First year").selectOption("1999");
  await page.getByLabel("Last year").selectOption("2023");
  await page.getByLabel("First period ends").selectOption("2012");
  await page.getByLabel("Temperature metric").selectOption("anomaly");
  await page.getByRole("button", {name: "Update comparison"}).click();
  await expect(page.locator("#compare-status")).toHaveText("Comparison updated.");

  const csvText = await download(page, "Download CSV");
  const rows = csv(csvText);
  const analysis = JSON.parse(await download(page, "Download analysis JSON"));
  const {a, b} = analysis.settings;
  const dataset = analysis.dataset_id;
  expect(a).not.toBe(b);
  expect(analysis.location_search.map(item => item.requested)).toEqual(["Toronto", "Ottawa"]);
  expect(analysis.settings).toEqual({a, b, from: 1999, to: 2023, split: 2012, metric: "anomaly"});
  expect(dataset).toMatch(/^[a-f0-9]{64}$/);
  expect(analysis.source_hashes["annual.csv"]).toBe(dataset);
  expect(analysis.source_doi).toBe("10.5067/AP1B0BA5PD2K");
  expect(rows.map(row => Number(row.year))).toEqual(Array.from({length: 25}, (_, index) => 1999 + index));
  for (const row of rows) {
    expect([row.cell_a, row.cell_b]).toEqual([a, b]);
    expect(row.period).toBe(Number(row.year) <= 2012 ? "early" : "late");
    expect([row.a_c, row.b_c, row.difference_b_minus_a_c].every(value => value !== "" && Number.isFinite(Number(value)))).toBe(true);
    expect(Number(row.difference_b_minus_a_c)).toBeCloseTo(Number(row.b_c) - Number(row.a_c), 10);
  }

  const changes = {};
  for (const [index, name] of ["early", "late"].entries()) {
    const period = rows.filter(row => row.period === name);
    const aMean = average(period.map(row => row.a_c));
    const bMean = average(period.map(row => row.b_c));
    expect(analysis.periods[name].a).toBeCloseTo(aMean, 10);
    expect(analysis.periods[name].b).toBeCloseTo(bMean, 10);
    expect(analysis.periods[name].difference).toBeCloseTo(bMean - aMean, 10);
    const cells = page.locator("#period-table tr").nth(index).locator("td");
    await expect(cells).toHaveText([
      period.length + " / " + period.length, aMean.toFixed(2), bMean.toFixed(2), (bMean - aMean).toFixed(2),
    ]);
    changes[name] = {a: aMean, b: bMean};
  }
  expect(analysis.periods.difference.a).toBeCloseTo(changes.late.a - changes.early.a, 10);
  expect(analysis.periods.difference.b).toBeCloseTo(changes.late.b - changes.early.b, 10);

  const shareURL = await page.getByLabel("Link to this comparison").inputValue();
  const table = await page.locator("#period-table").innerText();
  const shared = await browser.newPage();
  try {
    await shared.goto(shareURL);
    await expect(shared.locator("#period-table")).toHaveText(table, {useInnerText: true});
    expect(await download(shared, "Download CSV")).toBe(csvText);
    const rerun = JSON.parse(await download(shared, "Download analysis JSON"));
    expect(rerun.settings).toEqual(analysis.settings);
    expect(rerun.periods).toEqual(analysis.periods);
    expect(rerun.source_hashes).toEqual(analysis.source_hashes);
  } finally {
    await shared.close();
  }
});

test("the winter reference and exported anomalies use all 30 years", async ({page}) => {
  await page.goto("/explorer/compare.html");
  await navigate(page, "Seasons");
  await expect(page.getByLabel("Reference start")).toHaveValue("1991");
  await expect(page.getByLabel("Reference end")).toHaveValue("2020");
  await page.locator("#season").selectOption("winter");
  await page.getByLabel("Reference start").fill("1995");
  await page.getByRole("button", {name: "Update chart"}).click();
  await expect(page.locator("#season-coverage")).toContainText("1995–2020 · 26 / 26 complete years");
  await page.getByRole("button", {name: "Use 1991–2020"}).click();
  await expect(page.locator("#season-coverage")).toHaveText("1991–2020 · 30 / 30 complete years · -5.03 °C reference mean");

  const rows = csv(await download(page, "Download seasonal CSV"));
  expect(rows.map(row => Number(row.year))).toEqual(Array.from({length: 34}, (_, index) => 1991 + index));
  expect(Number(rows[0].mean_c)).toBeCloseTo(-4.266781955295116, 10);
  const reference = average(rows.slice(0, 30).map(row => row.mean_c));
  await page.getByText("Seasonal values", {exact: true}).click();
  await expect(page.locator("#season-rows tr").first().locator("td")).toHaveText(["-4.27", "0.77"]);
  for (const row of rows) {
    expect([row.season, row.reference_start, row.reference_end]).toEqual(["winter", "1991", "2020"]);
    expect(Number(row.reference_mean_c)).toBeCloseTo(reference, 10);
    expect(Number(row.anomaly_c)).toBeCloseTo(Number(row.mean_c) - reference, 10);
  }
});

test("station and heat downloads reflect the chosen research controls", async ({page}) => {
  await page.goto("/explorer/compare.html");
  await navigate(page, "Stations");
  await page.locator("#station-select").selectOption("6048268");
  const station = JSON.parse(await download(page, "Download benchmark JSON"));
  expect(station.station_id).toBe("6048268");
  await expect(page.locator("#station-summary td").first())
    .toHaveText(station.sample.paired_years + " / " + station.sample.requested_years);

  await navigate(page, "Compare");
  await navigate(page, "Heat Extremes");
  await page.getByLabel("Threshold (°C)").fill("27.5");
  await page.getByRole("button", {name: "Update heat results"}).click();
  await expect(page.locator("#heat-status")).toHaveText("Heat results updated.");
  const daily = csv(await download(page, /Download selected year/));
  const result = JSON.parse(await download(page, "Download annual results JSON"));
  const year = Number(await page.getByLabel("Map year").inputValue());
  expect(result.threshold_c).toBe(27.5);
  const observed = daily.filter(row => row.maximum_c !== "");
  expect(observed.length).toBeGreaterThan(0);
  const summary = result.years.find(row => row.year === year);
  expect(summary.valid).toBe(observed.length);
  expect(summary.hotDays).toBe(observed.filter(row => Number(row.maximum_c) > result.threshold_c).length);
});

test("grouped navigation and map details update through the main explorer", async ({page}) => {
  await page.goto("/");
  const geography = page.getByRole("button", {name: "Geography", exact: true});
  await expect(page.getByRole("link", {name: "Explorer", exact: true})).toHaveAttribute("aria-current", "page");
  await geography.focus();
  await page.keyboard.press("Enter");
  await expect(geography).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", {name: "Ontario Regions", exact: true})).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(geography).toBeFocused();
  await expect(geography).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", {name: "Map display options"}).click();
  await expect(page.getByRole("switch", {name: /OLED mode/})).toBeVisible();
  await page.getByRole("button", {name: "Map display options"}).click();

  const details = page.getByRole("region", {name: "Map details"});
  await expect(details).toContainText("Near Toronto");
  const scale = details.locator(".leaflet-control-scale-line");
  const initialScale = await scale.innerText();
  await page.getByRole("button", {name: "Zoom in", exact: true}).click();
  await expect(scale).not.toHaveText(initialScale);
  await page.locator("#search").fill("52, -85");
  await page.getByRole("button", {name: "Find location"}).click();
  await expect(details.locator("#map-place")).toHaveText("Northern Ontario");
  await expect(details).toContainText("85.000° W");
  await page.getByRole("button", {name: "Coverage", exact: true}).click();
  await expect(details).toContainText("30 complete years");
  await expect(details).toContainText("Complete annual records");
  await details.getByRole("checkbox", {name: "Ontario boundary"}).uncheck();
  await expect(details.getByRole("checkbox", {name: "Ontario boundary"})).not.toBeChecked();
  await expect(details.getByRole("link", {name: /Statistics Canada/})).toBeVisible();
});

test("regional drawing, coverage and reproducible downloads", async ({page}) => {
  await page.goto("/");
  await navigate(page, "Ontario Regions");
  await expect(page.locator("#region-trends tr")).toHaveCount(3);
  let report=JSON.parse(await download(page,"Download analysis JSON"));
  expect(report.rows).toHaveLength(30);
  expect(report.trends.every(t=>t!==null)).toBe(true);
  await page.locator("#preset-a").selectOption("ontario");
  await page.locator("#draw-a").click();
  const map=await page.locator("#regions-map").boundingBox();
  await page.mouse.click(map.x+map.width*.35,map.y+map.height*.3);
  await page.mouse.click(map.x+map.width*.65,map.y+map.height*.7);
  await expect(page.locator("#preset-a")).toHaveValue("custom");
  report=JSON.parse(await download(page,"Download analysis JSON"));
  expect(report.first.bounds.north).toBeGreaterThan(report.first.bounds.south);
  expect(report.first.areaKm2).toBeGreaterThan(0);
  const annual=csv(await download(page,"Download annual CSV"));
  expect(annual).toHaveLength(30);
  expect(Number(annual[0].a_c)).toBeCloseTo(report.rows[0].a,10);
  await page.locator("#a-north").fill("-89");
  await page.getByRole("button",{name:"Update comparison"}).click();
  await expect(page.locator("#region-json")).toBeDisabled();
});

test("Canada map variables, masks, and research report", async ({page}) => {
  await page.goto("/");
  await navigate(page, "Canada");
  await expect(page.locator("#canada-a option")).toHaveCount(13);
  await expect(page.locator("#canada-table tr")).toHaveCount(3);
  for(const variable of ["PRECTOTCORR","RH2M","WS10M","T2M"]){
    await page.locator("#canada-variable").selectOption(variable);
    for(const mask of ["land","water","all"]){
      await page.locator("#canada-mask").selectOption(mask);
      await expect(page.locator("#canada-map-status")).toContainText("Ontario");
      await expect(page.locator("#canada-table tr").first()).not.toContainText("—");
    }
  }
  await page.locator("#canada-mask").selectOption("land");
  const report=JSON.parse(await download(page,"Download analysis JSON"));
  expect(report.variable).toBe("T2M");
  expect(report.mask).toBe("land");
  expect(report.rows).toHaveLength(30);
  expect(report.a.areaKm2).toBeGreaterThan(0);
  expect(report.grid.regions[0].weights.length).toBeGreaterThan(0);
  const annual=csv(await download(page,"Download CSV"));
  expect(annual).toHaveLength(30);
  expect(Number(annual[0].a)).toBeCloseTo(report.rows[0].a,10);
  await page.locator("#canada-digital").check();
  await page.locator("#canada-digital").uncheck();
  await page.locator("#canada-b").selectOption("62");
  await expect(page.locator("#canada-chart-b")).toHaveText("Nunavut");
  const html=await download(page,"Download research report");
  expect(html).toContain("Nunavut");
  expect(html).toContain("Methodology and limitations");
  expect(html).toContain("NASA POWER");
  expect(html).toContain("<svg");
});


test("Canada custom regions compare all variables and export exact bounds", async ({page}) => {
  await page.goto("/");
  await navigate(page, "Canada Regions");
  await expect(page.locator("#region-trends tr")).toHaveCount(3);
  for(const variable of ["PRECTOTCORR","RH2M","WS10M","T2M"]){
    await page.locator("#region-variable").selectOption(variable);
    const report=JSON.parse(await download(page,"Download analysis JSON"));
    expect(report.variable).toBe(variable);
    expect(report.rows).toHaveLength(30);
    expect(report.trends.every(t=>t!==null)).toBe(true);
    expect(report.first.weights.length).toBeGreaterThan(0);
    expect(report.variable_sha256).toMatch(/^[a-f0-9]{64}$/);
  }
  await page.locator("#preset-a").selectOption("Prairies");
  await page.locator("#a-north").fill("54.5");
  await expect(page.locator("#region-json")).toBeDisabled();
  await page.getByRole("button",{name:"Update comparison"}).click();
  let report=JSON.parse(await download(page,"Download analysis JSON"));
  expect(report.first.bounds.north).toBe(54.5);
  const annual=csv(await download(page,"Download annual CSV"));
  expect(annual).toHaveLength(30);
  expect(Number(annual[0].a)).toBeCloseTo(report.rows[0].a,10);
  await page.locator("#fit-grid").click();
  await page.locator("#draw-b").click();
  const map=await page.locator("#regions-map").boundingBox();
  await page.mouse.click(map.x+map.width*.42,map.y+map.height*.37);
  await page.mouse.click(map.x+map.width*.58,map.y+map.height*.63);
  await expect(page.locator("#preset-b")).toHaveValue("custom");
  report=JSON.parse(await download(page,"Download analysis JSON"));
  expect(report.second.bounds.north).toBeGreaterThan(report.second.bounds.south);
  await page.locator("#b-north").fill("35");
  await expect(page.locator("#region-json")).toBeDisabled();
  await page.getByRole("button",{name:"Update comparison"}).click();
  await expect(page.locator("#region-json")).toBeDisabled();
});

test("Display owns the OLED preference and grouped navigation works on mobile", async ({page}) => {
  await page.goto("/");
  await expect(page.locator("[data-oled-toggle]")).toHaveCount(1);
  await expect(page.locator("[data-oled-toggle]")).toBeHidden();
  await page.getByRole("button", {name: "Map display options"}).click();
  await page.getByRole("switch", {name: /OLED mode/}).check();
  await expect(page.locator("html")).toHaveClass(/oled/);
  await navigate(page, "Canada Regions");
  await expect(page.getByRole("button", {name: "Geography", exact: true})).toHaveAttribute("data-current-section", "");
  await expect(page.locator("html")).toHaveClass(/oled/);
  await page.getByRole("button", {name: "Display", exact: true}).click();
  await expect(page.getByRole("switch", {name: /OLED mode/})).toBeChecked();
  await page.getByRole("switch", {name: /OLED mode/}).uncheck();
  await expect(page.locator("html")).not.toHaveClass(/oled/);
  await page.setViewportSize({width: 390, height: 844});
  const mobile = page.getByRole("button", {name: "Tools", exact: true});
  await expect(mobile).toBeVisible();
  await mobile.click();
  const climate = page.getByRole("button", {name: "Climate", exact: true});
  await climate.click();
  await expect(page.getByRole("link", {name: "Heat Extremes", exact: true})).toBeVisible();
  await page.getByRole("link", {name: "Heat Extremes", exact: true}).click();
  await expect(page.getByRole("button", {name: "Tools", exact: true})).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("html")).not.toHaveClass(/oled/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

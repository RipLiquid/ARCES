"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const H = require("../explorer/heat-core.js");

test("strictly above threshold, gaps break runs, and spells end at the year boundary", () => {
  const site = {daily: {"1999-12-31": 35, "2000-01-01": 31, "2000-01-02": 31,
    "2000-01-03": null, "2000-01-04": 32, "2000-01-05": 30, "2000-12-31": 35, "2001-01-01": 35}};
  assert.deepEqual(H.heatYear(site, 2000, 30), {year: 2000, hotDays: 4, longest: 2, valid: 5, expected: 366});
  assert.deepEqual(H.heatYear(site, 2002, 30), {year: 2002, hotDays: null, longest: null, valid: 0, expected: 365});
  assert.throws(() => H.heatYear(site, 2000, NaN), RangeError);
});

test("daily validation rejects out-of-calendar input and duplicate locations", () => {
  const site = {id: "1_2", name: "Example", lat: 44, lon: -79, daily: {"2024-02-29": 1}};
  const data = {schema_version: 1, years: [2024], source: {kind: "merra2_grid"}, sites: [site]};
  assert.equal(H.validate(data), data);
  assert.throws(() => H.validate({...data, sites: [site, site]}), TypeError);
  assert.throws(() => H.validate({...data, sites: [{...site, daily: {"2024-02-30": 1}}]}), TypeError);
});

test("five years of published station daily observations reproduce counts and downloadable coverage", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const raw = fs.readFileSync(path.join(__dirname, "../explorer/heat-data.js"), "utf8");
  const D = H.validate(JSON.parse(raw.slice("window.ARCES_HEAT = ".length).trim().slice(0, -1)));
  assert.equal(D.source.kind, "station_daily");
  assert.equal(D.sites.length, 3);
  assert.deepEqual(D.years, [2020, 2021, 2022, 2023, 2024]);
  const site = D.sites.find(row => row.id === "6105978");
  const values = Object.entries(site.daily).filter(([day, value]) => day.startsWith("2024-") && value !== null);
  const summary = H.heatYear(site, 2024, 30);
  assert.equal(summary.valid, values.length);
  assert.equal(summary.hotDays, values.filter(([, value]) => value > 30).length);
  const csv = H.dailyCsv(site, 2024, 30, D.source.kind);
  assert.equal(csv.trim().split("\r\n").length, 367);
  assert.match(csv, /2024-02-29/);
});

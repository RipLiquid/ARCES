"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const C = require("../explorer/compare-core.js");

test("place summaries use common years and retain gaps and genuine zeroes", () => {
  const rows = C.pairYears([1999, 2000, 2001, 2002], [-1, 0, null, 3], [1, 0, 8, 5], 2000, 2002);
  assert.deepEqual(rows, [
    {year: 2000, a: 0, b: 0, difference: 0},
    {year: 2001, a: null, b: 8, difference: null},
    {year: 2002, a: 3, b: 5, difference: 2},
  ]);
  assert.deepEqual(C.pairedSummary(rows), {a: 1.5, b: 2.5, difference: 1, years: [2000, 2002]});
  assert.deepEqual(C.pairedSummary([]), {a: null, b: null, difference: null, years: []});
  assert.throws(() => C.pairYears([], [], [], 2020, 2010), RangeError);
});

test("period differences require both locations and every year in both windows", () => {
  const years = [1995, 1996, 1997, 1998];
  const rows = C.pairYears(years, [2, 4, 6, 8], [0, 0, 3, 5], 1995, 1998);
  assert.deepEqual(C.periodSummary(rows, 1996).difference, {a: 4, b: 4});
  rows[1] = {...rows[1], b: null, difference: null};
  const result = C.periodSummary(rows, 1996);
  assert.equal(result.early.expected, 2);
  assert.deepEqual(result.early.years, [1995]);
  assert.equal(result.difference, null);
});

const dataset = {
  years: [1995, 1996, 1997, 1998],
  cells: [{id: "1_2"}, {id: "1_3"}],
  sourceHashes: {"annual.csv": "a".repeat(64)},
};

test("share links round-trip valid state and reject unversioned or malformed selections", () => {
  const state = {...C.defaults(dataset), a: "1_3", metric: "anomaly"};
  const search = C.shareState(dataset, state);
  assert.deepEqual(C.readState(dataset, search), {state, warning: ""});
  assert.ok(C.readState(dataset, search.replace("a=1_3", "a=missing")).warning);
  assert.ok(C.readState(dataset, search + "&from=1996").warning);
  assert.ok(C.readState(dataset, search.replace("data=", "wrong=")).warning);
  assert.throws(() => C.shareState(dataset, {...state, split: state.to}), RangeError);
});

test("exports retain input provenance and the signed pair and period differences", () => {
  const data = {...dataset, metadata: {software_version: "0.4.0-dev"}, cells: [
    {id: "1_2", lat: 44, lon: -79, annual: [1, 2, 3, 4]},
    {id: "1_3", lat: 45, lon: -79, annual: [1, 3, 5, 7]},
  ]};
  const state = C.defaults(data);
  const result = C.comparison(data, state, () => null);
  assert.match(C.exportRows(result, state.split), /^year,.*\r\n1995,early,1_2,1_3,1,1,0/);
  const manifest = C.exportAnalysis(data, state, result);
  assert.equal(manifest.dataset_id, data.sourceHashes["annual.csv"]);
  assert.equal(manifest.points[0].latitude, 44);
  assert.deepEqual(manifest.periods.difference, {a: 2, b: 4});
});

test("the published Toronto–Ottawa comparison reproduces the reference period changes", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const vm = require("node:vm");
  const context = {window: {}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../explorer/data.js"), "utf8"), context);
  const data = context.window.ARCES_DATA;
  const state = C.defaults(data);
  const climate = require("../explorer/core.js");
  const comparison = C.comparison(data, state, climate.referenceMean);
  const round = number => number.toFixed(3);
  assert.equal(comparison.rows.length, 30);
  assert.equal(round(comparison.periods.difference.a), "0.743");
  assert.equal(round(comparison.periods.difference.b), "0.889");
  assert.deepEqual(C.readState(data, C.shareState(data, state)).state, state);
});

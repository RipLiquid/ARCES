"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const S = require("../explorer/seasonal-core.js");

test("reference periods require every named year and preserve genuine zero", () => {
  assert.deepEqual(S.baseline([1999, 2000, 2001], [null, -2, 2], 2000, 2001), {mean: 0, count: 2, expected: 2});
  assert.deepEqual(S.baseline([1999, 2000, 2001], [null, -2, 2], 1999, 2001), {mean: null, count: 2, expected: 3});
  assert.throws(() => S.baseline([2000], [0], 2000, 1999), RangeError);
});

test("the packaged Ontario series show December coverage and enforce the WMO reference", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const raw = fs.readFileSync(path.join(__dirname, "../explorer/seasonal-data.js"), "utf8");
  const D = S.validate(JSON.parse(raw.slice("window.ARCES_SEASONAL = ".length).trim().slice(0, -1)));
  const cell = D.cells.find(row => row.id === "268_161");
  assert.equal(D.cells.length, 398);
  assert.equal(cell.seasons.winter[0], null);
  assert.deepEqual(S.seasonalRows(D, cell, "summer", 1991, 2020).reference, {mean: null, count: 26, expected: 30});
  assert.equal(S.seasonalRows(D, cell, "winter", 1996, 2024).reference.count, 29);
  assert.throws(() => S.validate({...D, cells: [cell, cell]}), TypeError);
});

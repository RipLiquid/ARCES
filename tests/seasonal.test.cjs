"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const S = require("../explorer/seasonal-core.js");

test("reference periods require every named year and preserve genuine zero", () => {
  assert.deepEqual(S.baseline([1999, 2000, 2001], [null, -2, 2], 2000, 2001), {mean: 0, count: 2, expected: 2});
  assert.deepEqual(S.baseline([1999, 2000, 2001], [null, -2, 2], 1999, 2001), {mean: null, count: 2, expected: 3});
  assert.throws(() => S.baseline([2000], [0], 2000, 1999), RangeError);
});

test("the Ontario package covers every standard reference year, including the first winter", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const raw = fs.readFileSync(path.join(__dirname, "../explorer/seasonal-data.js"), "utf8");
  const D = S.validate(JSON.parse(raw.slice("window.ARCES_SEASONAL = ".length).trim().slice(0, -1)));
  const cell = D.cells.find(row => row.id === "268_161");
  assert.equal(D.cells.length, 398);
  assert.deepEqual(D.years, Array.from({length: 34}, (_, index) => 1991 + index));
  for (const centre of D.cells) {
    for (const season of S.seasons) {
      const series = centre.seasons[season];
      assert.ok(series.every(Number.isFinite), centre.id + " " + season);
      const {count, expected} = S.baseline(D.years, series, 1991, 2020);
      assert.deepEqual({count, expected}, {count: 30, expected: 30});
    }
  }
  const winter = S.seasonalRows(D, cell, "winter", 1991, 2020);
  assert.ok(Math.abs(winter.rows[0].temperature - (-4.266781955295116)) < 1e-12);
  assert.ok(Math.abs(winter.reference.mean - (-5.034736460901905)) < 1e-12);
  assert.throws(() => S.validate({...D, cells: [cell, cell]}), TypeError);
});

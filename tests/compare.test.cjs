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

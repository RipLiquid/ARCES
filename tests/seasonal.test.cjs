"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const S = require("../explorer/seasonal-core.js");

test("reference periods require every named year and preserve genuine zero", () => {
  assert.deepEqual(S.baseline([1999, 2000, 2001], [null, -2, 2], 2000, 2001), {mean: 0, count: 2, expected: 2});
  assert.deepEqual(S.baseline([1999, 2000, 2001], [null, -2, 2], 1999, 2001), {mean: null, count: 2, expected: 3});
  assert.throws(() => S.baseline([2000], [0], 2000, 1999), RangeError);
});

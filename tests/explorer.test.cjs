"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const C = require("../explorer/core.js");
const context = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../explorer/data.js"),"utf8"), context);
const D = context.window.ARCES_DATA;

test("all 398 real cells and 11,940 complete annual values are packaged", () => {
  assert.equal(D.cells.length,398);
  assert.equal(D.years.length,30);
  assert.equal(D.years[0],1995);
  assert.equal(D.years.at(-1),2024);
  assert.equal(D.cells.flatMap(c => c.annual).filter(C.valid).length,11940);
  assert.equal(D.metadata.software_version,"0.4.0-dev");
});
test("temperature scale remains fixed across every animation year", () => {
  const range = C.domain(D,"temperature");
  D.cells.forEach(cell => cell.annual.forEach((value,index) => {
    assert.equal(C.valueFor(cell,"temperature",index),value);
    assert.ok(value >= range[0] && value <= range[1]);
  }));
});
test("trend scale is symmetric; full-period values do not change with playback", () => {
  const [lo,hi] = C.domain(D,"trend");
  assert.equal(lo,-hi);
  D.cells.forEach(cell => {
    assert.equal(C.valueFor(cell,"trend",0),C.valueFor(cell,"trend",29));
    assert.ok(cell.slope >= lo && cell.slope <= hi);
  });
  assert.equal(D.cells.filter(C.includesZero).length,336);
});
test("coverage uses complete years, and missing years remain unavailable", () => {
  const cell = {annual:[1,null,3],slope:null,completeYears:2,lower:null,upper:null};
  assert.equal(C.valueFor(cell,"temperature",1),null);
  assert.equal(C.valueFor(cell,"temperature",5),null);
  assert.equal(C.valueFor(cell,"trend",0),null);
  assert.equal(C.valueFor(cell,"coverage",0),2);
  assert.equal(C.includesZero(cell),false);
  assert.equal(C.color(null,[0,3],"temperature"),"#7b8794");
});
test("search finds a selected grid centre, never invents a Toronto station", () => {
  const cell = C.nearest(D.cells,{lat:43.65,lon:-79.38});
  assert.equal(cell.id,"268_161");
  assert.equal(cell.lat,44);
  assert.equal(cell.lon,-79.375);
  assert.ok(C.distance(cell,{lat:43.65,lon:-79.38}) > 38);
  assert.equal(C.distance(cell,cell),0);
  assert.equal(C.nearest([],{lat:0,lon:0}),null);
});
test("color scale clamps values and handles zero, missing and endpoints", () => {
  assert.notEqual(C.color(0,[-1,1],"trend"),C.color(null,[-1,1],"trend"));
  assert.equal(C.color(-9,[-1,1],"trend"),C.color(-1,[-1,1],"trend"));
  assert.equal(C.color(9,[-1,1],"trend"),C.color(1,[-1,1],"trend"));
  assert.equal(C.valid(NaN),false);
  assert.equal(C.valid(Infinity),false);
  assert.equal(C.includesZero({lower:0,upper:1}),true);
});

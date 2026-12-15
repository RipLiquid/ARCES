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
test("grid context separates nearby places from remote Ontario locations", () => {
  const toronto = C.findPoint(D.cells, "Toronto").cell;
  assert.equal(C.placeContext(toronto).title, "Near Toronto");
  assert.equal(C.placeContext(toronto).distanceLabel, "About 39 km from Toronto");
  const northern = D.cells.find(cell => cell.lat === 52 && cell.lon === -85);
  assert.equal(C.placeContext(northern).title, "Northern Ontario");
  assert.match(C.placeContext(northern).distanceLabel, /About 202 km from Attawapiskat/);
  assert.equal(C.findPoint(D.cells, "Attawapiskat").query, "Attawapiskat");
});

test("color scale clamps values and handles zero, missing and endpoints", () => {
  assert.notEqual(C.color(0,[-1,1],"trend"),C.color(null,[-1,1],"trend"));
  assert.equal(C.color(-9,[-1,1],"trend"),C.color(-1,[-1,1],"trend"));
  assert.equal(C.color(9,[-1,1],"trend"),C.color(1,[-1,1],"trend"));
  assert.equal(C.valid(NaN),false);
  assert.equal(C.valid(Infinity),false);
  assert.equal(C.includesZero({lower:0,upper:1}),true);
});

test("annual anomalies reproduce the complete 1995–2024 reference at every centre", () => {
  const cells = D.cells.map(cell => ({...cell, referenceMean:C.referenceMean(D.years,cell.annual)}));
  const [low,high] = C.domain({...D,cells},"anomaly");
  assert.equal(low,-high);
  assert.ok(low < 0);
  for (const cell of cells) {
    const reference = cell.annual.reduce((sum,value) => sum + value / 30,0);
    const anomalies = D.years.map((_,index) => C.valueFor(cell,"anomaly",index));
    assert.ok(Math.abs(cell.referenceMean - reference) < 1e-12);
    assert.ok(anomalies.every(value => C.valid(value) && value >= low && value <= high));
    assert.ok(Math.abs(anomalies.reduce((sum,value) => sum + value,0)) < 1e-12);
  }
  assert.notEqual(C.color(0,[low,high],"anomaly"),C.color(low,[low,high],"anomaly"));
});

test("anomaly reference requires all baseline years and treats zero as valid", () => {
  const years = Array.from({length:32},(_,index) => 1994 + index);
  const annual = [5,...Array(30).fill(0),null];
  const referenceMean = C.referenceMean(years,annual);
  assert.equal(referenceMean,0);
  assert.equal(C.referenceMean(years.slice(2),annual.slice(2)),null);
  const cell = {id:"1_2",lat:44,lon:-79,annual,referenceMean};
  assert.equal(C.valueFor(cell,"anomaly",0),5);
  assert.equal(C.valueFor(cell,"anomaly",1),0);
  assert.equal(C.valueFor(cell,"anomaly",31),null);
  assert.match(C.annualCsv(cell,years),/1995,true,0,1995,2024,0,0\r\n/);
  assert.match(C.annualCsv(cell,years),/2025,false,,1995,2024,0,\r\n/);
  annual[15] = null;
  cell.referenceMean = C.referenceMean(years,annual);
  assert.equal(cell.referenceMean,null);
  assert.equal(C.valueFor(cell,"anomaly",0),null);
  assert.match(C.annualCsv(cell,years),/1994,true,5,1995,2024,,\r\n/);
});

test("comparison location lookup supports place names, coordinates and exact grid IDs", () => {
  const toronto = C.findPoint(D.cells, "toronto");
  assert.equal(toronto.cell.id, "268_161");
  assert.ok(toronto.distanceKm > 38 && toronto.distanceKm < 40);
  assert.equal(C.findPoint(D.cells, "44, -79.375").cell.id, toronto.cell.id);
  assert.equal(C.findPoint(D.cells, toronto.cell.id).distanceKm, 0);
  assert.equal(C.findPoint(D.cells, "999, -80"), null);
});

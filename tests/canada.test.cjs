"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const D=JSON.parse(fs.readFileSync(path.join(__dirname,"../explorer/canada-data.js"),"utf8").trim().replace(/^window.ARCES_CANADA = /,"").replace(/;$/,""));
test("Canada package covers all 13 divisions and 30 years",()=>{
 assert.deepEqual(D.regions.map(r=>r.id),["10","11","12","13","24","35","46","47","48","59","60","61","62"]);
 assert.deepEqual(D.years,Array.from({length:30},(_,i)=>1995+i));
 assert.equal(new Set(D.regions.map(r=>r.name)).size,13);
 for(const r of D.regions){
  assert.ok(r.areaClosureRelativeError<.001);
  assert.ok(["Polygon","MultiPolygon"].includes(r.geometry.type));
  assert.ok(["Polygon","MultiPolygon"].includes(r.displayLambert.type));
  assert.ok(Math.abs(r.weights.reduce((s,w)=>s+w[2],0)-r.masks.all.areaKm2)<1e-5);
  assert.ok(Math.abs(r.weights.reduce((s,w)=>s+w[3],0)-r.masks.land.areaKm2)<1e-5);
  assert.ok(r.weights.every(w=>w[2]>0&&w[3]>=0&&w[3]<=w[2]));
 }
});
test("masked area and complete annual aggregates conserve full-area totals",()=>{
 for(const r of D.regions){
  const {all,land,water}=r.masks;
  assert.ok(Math.abs(all.areaKm2-land.areaKm2-water.areaKm2)<1e-5);
  for(const v of Object.keys(D.variables)){
   const attrs=D.variables[v];
   for(const mask of [all,land,water]){
    assert.equal(mask.variables[v].annual.length,30);
    assert.ok(mask.variables[v].coverage.every(c=>c>=0&&c<=1));
    for(const [i,value] of mask.variables[v].annual.entries()){
     assert.ok(Number.isFinite(value),r.name+" "+v);
     assert.ok(value>=attrs.valid_min-1e-7&&value<=attrs.valid_max+1e-7);
     assert.ok(mask.variables[v].coverage[i]>=1-1e-10);
    }
   }
   for(let i=0;i<30;i++){
    const full=all.variables[v].annual[i],l=land.variables[v].annual[i],w=water.variables[v].annual[i];
    if([full,l,w].every(Number.isFinite))assert.ok(Math.abs(full-(l*land.areaKm2+w*water.areaKm2)/all.areaKm2)<1e-8);
   }
  }
 }
});

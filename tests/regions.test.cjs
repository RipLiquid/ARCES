const assert=require("node:assert/strict");
const test=require("node:test");
const R=require("../explorer/regions-core.js");
const fs=require("node:fs");
const D=JSON.parse(fs.readFileSync(require("node:path").join(__dirname,"../explorer/data.js"),"utf8").trim().replace(/^window.ARCES_DATA = /,"").replace(/;$/,""));
test("rectangular partial footprints partition consistently and shrink poleward",()=>{
 const c={lat:48,lon:-85};
 const all=R.weight(c,R.presets.ontario);
 assert.ok(Math.abs(R.weight(c,R.presets.north)+R.weight(c,R.presets.south)-all)<1e-8);
 assert.ok(R.weight({lat:55,lon:-85},R.presets.ontario)<all);
});
test("regional output conserves represented area and includes 30 complete years",()=>{
 const result=R.compare(D,R.presets.north,R.presets.south);
 const whole=R.region(D,R.presets.ontario);
 assert.ok(Math.abs(result.first.areaKm2+result.second.areaKm2-whole.areaKm2)<1e-6);
 for(let i=0;i<30;i++){
  const a=result.first,b=result.second;
  assert.ok(Math.abs((a.rows[i].value*a.areaKm2+b.rows[i].value*b.areaKm2)/whole.areaKm2-whole.rows[i].value)<1e-10);
 }
 assert.ok(result.trends.every(t=>t&&t.lower<=t.slope&&t.upper>=t.slope));
 assert.ok(Math.abs(result.trends[1].slope-result.trends[0].slope-result.trends[2].slope)<1e-10);
});
test("missing data suppresses the fixed-area mean and trend",()=>{
 const data={years:D.years,cells:[{lat:48,lon:-85,id:"test",annual:Array(30).fill(2)},{lat:49,lon:-85,id:"missing",annual:[null,...Array(29).fill(1)]}]};
 const r=R.region(data,R.presets.ontario);
 assert.equal(r.rows[0].value,null);assert.ok(r.rows[0].coverage<1);assert.equal(R.trend(r.rows),null);
 assert.throws(()=>R.region(data,{south:49,north:48,west:-85,east:-84}),RangeError);
});
test("exact linear trend",()=>{const rows=D.years.map(year=>({year,value:2+(year-1995)*0.1}));assert.ok(Math.abs(R.trend(rows).slope-1)<1e-12);});
test("regional trend matches the native result at a single complete centre",()=>{
 const cell=D.cells.find(c=>c.id==="268_161");
 const result=R.region(D,{south:cell.lat-.1,north:cell.lat+.1,west:cell.lon-.1,east:cell.lon+.1});
 assert.equal(result.cellCount,1);
 const fit=R.trend(result.rows);
 assert.ok(Math.abs(fit.slope-cell.slope)<1e-10);
 assert.ok(Math.abs(fit.lower-cell.lower)<1e-10);
 assert.ok(Math.abs(fit.upper-cell.upper)<1e-10);
});

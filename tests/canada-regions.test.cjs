"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const crypto=require("node:crypto");
const C=require("../explorer/canada-regions-core.js");
const R=require("../explorer/regions-core.js");
function data(file,namespace){
  return JSON.parse(fs.readFileSync(path.join(__dirname,"../explorer",file),"utf8").trim().replace("window."+namespace+" = ","").replace(/;$/,""));
}
const D=data("canada-grid-data.js","ARCES_CANADA_GRID");
const P=data("canada-data.js","ARCES_CANADA");
function close(a,b,tol=1e-8){assert.ok(Math.abs(a-b)<=tol,`${a} differs from ${b} by ${Math.abs(a-b)}`);}
test("native package matches the verified provincial source and all four payloads",()=>{
  assert.deepEqual(D.source.power_sha256,P.source.power_sha256);
  assert.deepEqual(D.years,P.years);
  assert.deepEqual(D.latitudes,P.latitudes);
  assert.deepEqual(D.longitudes,P.longitudes);
  for(const [name,payload] of Object.entries(D.variables)){
    const bytes=Buffer.from(payload.data,"base64");
    assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"),payload.sha256);
    const values=C.decode(D,name);
    assert.equal(values.length,101*153*30);
    assert.ok(values.every(v=>Number.isNaN(v)||(v>=payload.valid_min&&v<=payload.valid_max)));
    // Independently reconstruct provincial aggregates from exact original
    // polygon weights and the packaged grid, including all masks.
    for(const region of P.regions){
      for(const mask of ["all","land","water"]){
        const reference=region.masks[mask];
        for(let k=0;k<30;k++){
          let sum=0,area=0;
          for(const [i,j,full,land] of region.weights){
            const w=mask==="all"?full:mask==="land"?land:full-land;
            if(w<=0)continue;
            sum+=w*values[(i*D.longitudes.length+j)*30+k];area+=w;
          }
          close(sum/area,reference.variables[name].annual[k],1e-8);
        }
      }
    }
  }
});
test("ellipsoid area matches independent PROJ reference and partitions exactly",()=>{
  // WGS84 CEA projected rectangle bounds generated using pyproj.
  close(C.area({south:44,west:-80,north:45,east:-79}),8837.369526149805,.001);
  const a={south:48.13,west:-129.12,north:54.71,east:-122.04};
  const values=C.decode(D,"T2M");
  const whole=C.region(D,values,a);
  close(whole.areaKm2,C.area(a),1e-7);
  const first=C.region(D,values,{...a,east:-125});
  const second=C.region(D,values,{...a,west:-125});
  close(first.areaKm2+second.areaKm2,whole.areaKm2,1e-7);
  for(let i=0;i<30;i++)close((first.rows[i].value*first.areaKm2+second.rows[i].value*second.areaKm2)/whole.areaKm2,whole.rows[i].value);
});
test("single partial native cell yields exactly its own series",()=>{
  const values=C.decode(D,"RH2M");
  const i=D.latitudes.indexOf(50),j=D.longitudes.indexOf(-100);
  const bounds={south:49.8,west:-100.2,north:50.1,east:-99.9};
  const region=C.region(D,values,bounds);
  assert.equal(region.cellCount,1);
  for(let k=0;k<30;k++)close(region.rows[k].value,values[(i*D.longitudes.length+j)*30+k]);
  const offset=(i*D.longitudes.length+j)*30;
  values[offset]=NaN;
  const missing=C.region(D,values,bounds);
  assert.equal(missing.rows[0].value,null);
  assert.equal(missing.rows[0].coverage,0);
  assert.equal(R.trend(missing.rows),null);
});
test("polar edge, input bounds, and paired trends",()=>{
  const values=C.decode(D,"WS10M");
  const pole=C.region(D,values,{south:89.75,north:90,west:-100.3125,east:-99.6875});
  assert.equal(pole.cellCount,1);
  assert.ok(pole.areaKm2>0);
  assert.equal(C.valid(D,{south:39,north:50,west:-100,east:-99}),false);
  assert.equal(C.valid(D,{south:50,north:50,west:-100,east:-99}),false);
  assert.throws(()=>C.region(D,values,{south:50,north:51,west:-150,east:-99}),RangeError);
  const b=C.presets["Great Lakes"];
  const result=C.compare(D,values,b,b,R.trend);
  assert.ok(result.rows.every(r=>r.difference===0));
  assert.equal(result.trends[2].slope,0);
});

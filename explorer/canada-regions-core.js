(function(root) {
"use strict";
const rad = Math.PI / 180;
const a = 6378.137;
const e2 = 1 - (1 - 1 / 298.257223563) ** 2;
const e = Math.sqrt(e2);
const keys = ["south", "west", "north", "east"];
const variables = {
  T2M: {label:"Temperature", unit:"°C"},
  PRECTOTCORR: {label:"Corrected precipitation rate", unit:"mm/day"},
  RH2M: {label:"Relative humidity", unit:"%"},
  WS10M: {label:"Wind speed", unit:"m/s"}
};
const presets = {
  "Pacific coast": {south:48,west:-129,north:54,east:-122},
  "Atlantic coast": {south:44,west:-66,north:49,east:-58},
  "Prairies": {south:49,west:-114,north:55,east:-97},
  "Great Lakes": {south:42,west:-88,north:48,east:-75},
  "Canadian Arctic": {south:68,west:-115,north:80,east:-80}
};
function extent(data) {
  return {south:data.latitudes[0]-.25, west:data.longitudes[0]-.3125,
    north:Math.min(90,data.latitudes.at(-1)+.25), east:data.longitudes.at(-1)+.3125};
}
function valid(data,b) {
  const x=extent(data);
  return keys.every(k=>Number.isFinite(b[k])) &&
    b.south>=x.south && b.north<=x.north && b.west>=x.west && b.east<=x.east &&
    b.south<b.north && b.west<b.east && area(b)>0;
}
// Integrated WGS84 ellipsoid surface area between two parallels, per radian
// of longitude. Equivalent to a cylindrical equal-area footprint intersection.
function strip(latitude) {
  const s=Math.sin(latitude*rad);
  return a*a*(1-e2)/2*(s/(1-e2*s*s)+Math.atanh(e*s)/e);
}
function area(b) {
  return (b.east-b.west)*rad*(strip(b.north)-strip(b.south));
}
function decode(data,variable) {
  if(!Object.hasOwn(variables,variable) || data.encoding!=="base64-float32-le-cell-major") throw new RangeError("Unknown variable or encoding");
  const raw=atob(data.variables[variable].data);
  const expected=data.years.length*data.latitudes.length*data.longitudes.length*4;
  if(raw.length!==expected)throw new RangeError("Unexpected grid byte length");
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  const view=new DataView(bytes.buffer);
  const values=new Float32Array(expected/4);
  for(let i=0;i<values.length;i++)values[i]=view.getFloat32(i*4,true);
  return values;
}
function region(data,values,bounds) {
  if(!valid(data,bounds))throw new RangeError("Bounds outside grid or unordered");
  const weights=[], count=data.years.length;
  const sums=new Float64Array(count), covered=new Float64Array(count);
  let total=0;
  for(let i=0;i<data.latitudes.length;i++){
    const south=Math.max(bounds.south,data.latitudes[i]-.25);
    const north=Math.min(bounds.north,data.latitudes[i]+.25,90);
    if(north<=south)continue;
    const stripArea=strip(north)-strip(south);
    for(let j=0;j<data.longitudes.length;j++){
      const west=Math.max(bounds.west,data.longitudes[j]-.3125);
      const east=Math.min(bounds.east,data.longitudes[j]+.3125);
      if(east<=west)continue;
      const weight=(east-west)*rad*stripArea;
      if(!(weight>0))continue;
      weights.push([i,j,weight]);
      total+=weight;
      const offset=(i*data.longitudes.length+j)*count;
      for(let k=0;k<count;k++){
        const value=values[offset+k];
        if(Number.isFinite(value)){sums[k]+=value*weight;covered[k]+=weight;}
      }
    }
  }
  return {bounds:{...bounds},areaKm2:total,cellCount:weights.length,weights,
    rows:data.years.map((year,k)=>({year,value:total>0&&covered[k]===total?sums[k]/total:null,
      coverage:total>0?covered[k]/total:null}))};
}
function compare(data,values,boundsA,boundsB,trend) {
  const first=region(data,values,boundsA), second=region(data,values,boundsB);
  const rows=data.years.map((year,i)=>{
    const a=first.rows[i].value,b=second.rows[i].value;
    return {year,a,b,difference:a===null||b===null?null:b-a};
  });
  return {first,second,rows,trends:[trend(first.rows),trend(second.rows),
    trend(rows.map(r=>({year:r.year,value:r.difference})))]};
}
const api={keys,variables,presets,extent,valid,area,decode,region,compare};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.ARCES_CANADA_REGIONS=api;
})(typeof window==="undefined"?globalThis:window);

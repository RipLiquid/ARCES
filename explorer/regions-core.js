(function(root) {
"use strict";
const presets={north:{south:48,north:57,west:-96,east:-74},south:{south:41,north:48,west:-96,east:-74},ontario:{south:41,north:57,west:-96,east:-74}};
const rad=Math.PI/180;
function valid(b){return ["south","north","west","east"].every(k=>Number.isFinite(b[k]))&&b.south>=-90&&b.north<=90&&b.west>=-180&&b.east<=180&&b.south<b.north&&b.west<b.east;}
function weight(c,b){
 const s=Math.max(b.south,c.lat-.25),n=Math.min(b.north,c.lat+.25),w=Math.max(b.west,c.lon-.3125),e=Math.min(b.east,c.lon+.3125);
 return n>s&&e>w?6371**2*(e-w)*rad*(Math.sin(n*rad)-Math.sin(s*rad)):0;
}
function region(data,b){
 if(!valid(b))throw new RangeError("Invalid bounds");
 const cells=data.cells.map(c=>({cell:c,area:weight(c,b)})).filter(c=>c.area>0);
 const area=cells.reduce((s,c)=>s+c.area,0);
 const rows=data.years.map((year,i)=>{
   let covered=0,total=0;
   for(const c of cells){const v=c.cell.annual[i];if(Number.isFinite(v)){covered+=c.area;total+=v*c.area;}}
   return {year,value:area>0&&covered===area?total/area:null,coverage:area?covered/area:null};
 });
 return {bounds:b,cellCount:cells.length,areaKm2:area,weights:cells.map(c=>({id:c.cell.id,areaKm2:c.area})),rows};
}
function trend(rows){
 if(rows.length!==30||rows.some((r,i)=>r.year!==1995+i||!Number.isFinite(r.value)))return null;
 const avg=rows.reduce((s,r)=>s+r.value,0)/30;
 const x=rows.map(r=>r.year-2009.5),sxx=x.reduce((s,v)=>s+v*v,0);
 const slope=rows.reduce((s,r,i)=>s+x[i]*(r.value-avg),0)/sxx;
 const score=rows.map((r,i)=>x[i]*(r.value-avg-slope*x[i]));
 let meat=score.reduce((s,v)=>s+v*v,0);
 for(let lag=1;lag<=3;lag++)for(let i=lag;i<30;i++)meat+=2*(1-lag/4)*score[i]*score[i-lag];
 const se=10*Math.sqrt(Math.max(0,meat)*30/28/(sxx*sxx)),estimate=10*slope,margin=2.048407141795244*se;
 return {slope:estimate,standardError:se,lower:estimate-margin,upper:estimate+margin,lag:3};
}
function compare(data,a,b){
 const first=region(data,a),second=region(data,b);
 const rows=data.years.map((year,i)=>{const a=first.rows[i].value,b=second.rows[i].value;return {year,a,b,difference:a===null||b===null?null:b-a};});
 return {first,second,rows,trends:[trend(first.rows),trend(second.rows),trend(rows.map(r=>({year:r.year,value:r.difference})))]};
}
const api={presets,valid,weight,region,trend,compare};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.ARCES_REGIONS=api;
})(typeof window==="undefined"?globalThis:window);

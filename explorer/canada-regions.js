(() => {
"use strict";
const C=window.ARCES_CANADA_REGIONS,D=window.ARCES_CANADA_GRID,R=window.ARCES_REGIONS,L=window.L;
const get=id=>document.getElementById(id);
const extent=C.extent(D), colors={a:"#6492ff",b:"#f4ad61"};
const map=L.map("regions-map",{crs:L.CRS.Simple,preferCanvas:true,minZoom:0,maxZoom:8,zoomSnap:.25});
map.attributionControl.setPrefix(false);
map.attributionControl.addAttribution('Map: <a href="https://www.naturalearthdata.com/">Natural Earth</a> · <a href="../docs/CANADA.md">Statistics Canada</a> · <a href="https://leafletjs.com/">Leaflet</a>');
const box=b=>[[b.south,b.west],[b.north,b.east]];
map.fitBounds(box(extent),{padding:[18,18]});
const land=L.geoJSON(window.ARCES_BASEMAP.land,{interactive:false}).addTo(map);
const lakes=L.geoJSON(window.ARCES_BASEMAP.lakes,{interactive:false}).addTo(map);
const provinces=L.geoJSON(window.ARCES_CANADA.regions.map(r=>r.cartographicGeometry),{interactive:false,style:{color:"#738996",weight:1,fill:false}}).addTo(map);
function theme(oled){
  land.setStyle({color:oled?"#333":"#435055",fillColor:oled?"#080808":"#263338",fillOpacity:1,weight:.8});
  lakes.setStyle({color:oled?"#333":"#435055",fillColor:oled?"#000":"#101a21",fillOpacity:1,weight:.8});
  provinces.setStyle({color:oled?"#666":"#738996"});
}
theme(document.documentElement.classList.contains("oled"));
document.addEventListener("arces-themechange",e=>theme(e.detail));
L.rectangle(box(extent),{color:"#93aab4",dashArray:"5 5",weight:1,fill:false,interactive:false}).addTo(map);
const marks=L.layerGroup().addTo(map);
const cornerMarks=L.layerGroup().addTo(map);
function fitGrid(){map.fitBounds(box(extent),{padding:[18,18]});}
fitGrid();
get("fit-grid").onclick=fitGrid;
let result=null,drawing=null,corner=null,variableCache=null,values=null;
function readBounds(key){return Object.fromEntries(C.keys.map(n=>[n,get(key+"-"+n).valueAsNumber]));}
function setBounds(key,b){
  C.keys.forEach(n=>get(key+"-"+n).value=b[n]);
  get("preset-"+key).value=Object.keys(C.presets).find(p=>C.keys.every(k=>C.presets[p][k]===b[k]))??"custom";
}
function dirty(){
  result=null;
  get("region-csv").disabled=true;get("region-json").disabled=true;
  get("region-status").textContent="Apply the updated selection to refresh the results.";
  get("region-summary").replaceChildren();
  get("region-trends").replaceChildren();
  get("annual-rows").replaceChildren();
  get("compare-chart").replaceChildren();
  get("result-variable").textContent="";
  marks.clearLayers();
}
function cancel(){
  drawing=null;corner=null;cornerMarks.clearLayers();
  for(const key of ["a","b"])get("draw-"+key).setAttribute("aria-pressed","false");
  get("draw-status").textContent="Choose Draw region A or B and select opposite corners.";
}
for(const key of ["a","b"]){
  for(const name of [...Object.keys(C.presets),"custom"]){
    const option=document.createElement("option");
    option.value=name;option.textContent=name==="custom"?"Custom rectangle":name;
    get("preset-"+key).append(option);
  }
  for(const n of C.keys){
    const label=document.createElement("label");label.textContent=n[0].toUpperCase()+n.slice(1)+" (°)";
    const input=document.createElement("input");input.id=key+"-"+n;input.type="number";input.step="any";input.required=true;
    const lat=n==="south"||n==="north";
    input.min=lat?extent.south:extent.west;input.max=lat?extent.north:extent.east;
    input.addEventListener("input",()=>{get("preset-"+key).value="custom";cancel();dirty();});
    label.append(input);get("bounds-"+key).append(label);
  }
  setBounds(key,C.presets[key==="a"?"Pacific coast":"Atlantic coast"]);
  get("preset-"+key).onchange=()=>{
    cancel();const b=C.presets[get("preset-"+key).value];if(b){setBounds(key,b);render();}
  };
  get("draw-"+key).setAttribute("aria-pressed","false");
  get("draw-"+key).onclick=()=>{
    if(drawing===key){cancel();return;}
    cancel();drawing=key;get("draw-"+key).setAttribute("aria-pressed","true");
    get("draw-status").textContent="Region "+key.toUpperCase()+": click the first corner. Escape cancels.";
    map.getContainer().scrollIntoView({block:"center"});
  };
}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&drawing)cancel();});
map.on("click",e=>{
  if(!drawing)return;
  const p={lat:Math.round(e.latlng.lat*10000)/10000,lng:Math.round(e.latlng.lng*10000)/10000};
  if(p.lat<extent.south||p.lat>extent.north||p.lng<extent.west||p.lng>extent.east){
    get("draw-status").textContent="Choose a point inside the dashed dataset extent.";return;
  }
  if(!corner){
    corner=p;L.circleMarker([p.lat,p.lng],{radius:5,color:colors[drawing],fillOpacity:1,interactive:false}).addTo(cornerMarks);
    get("draw-status").textContent="Click the opposite corner.";return;
  }
  const b={south:Math.min(corner.lat,p.lat),north:Math.max(corner.lat,p.lat),west:Math.min(corner.lng,p.lng),east:Math.max(corner.lng,p.lng)};
  if(!C.valid(D,b)){get("draw-status").textContent="Select a distinct opposite corner.";return;}
  setBounds(drawing,b);cancel();render();
});
get("fit-regions").onclick=()=>{
  if(result)map.fitBounds(L.latLngBounds(box(result.first.bounds)).extend(box(result.second.bounds)),{padding:[25,25]});
};
const fmt=(v,d=2)=>Number.isFinite(v)?v.toLocaleString("en-CA",{minimumFractionDigits:d,maximumFractionDigits:d}):"—";
function element(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}
function mean(rows){return rows.every(r=>Number.isFinite(r.value))?rows.reduce((s,r)=>s+r.value,0)/rows.length:null;}
function render(){
  const a=readBounds("a"),b=readBounds("b"),variable=get("region-variable").value;
  if(!C.valid(D,a)||!C.valid(D,b)){
    dirty();get("region-status").textContent="Enter ordered bounds inside the dashed dataset extent.";return;
  }
  if(variableCache!==variable){values=C.decode(D,variable);variableCache=variable;}
  const meta=C.variables[variable];
  result={variable,unit:meta.unit,...C.compare(D,values,a,b,R.trend)};
  marks.clearLayers();
  const cards=[];
  for(const [key,r] of [["a",result.first],["b",result.second]]){
    const name=get("preset-"+key).value;
    const title="Region "+key.toUpperCase()+(name==="custom"?"":" · "+name);
    L.rectangle(box(r.bounds),{color:colors[key],weight:2,fillOpacity:.1,interactive:false}).addTo(marks);
    const card=document.createElement("article");
    card.append(element("h3",title),element("strong",fmt(mean(r.rows))+" "+meta.unit),
      element("p",fmt(r.areaKm2,0)+" km² · "+r.cellCount.toLocaleString()+" intersecting cells"),
      element("p",r.rows.filter(row=>row.value!==null).length+"/30 complete years"));
    cards.push(card);
    get("legend-"+key).textContent=title;
  }
  get("region-summary").replaceChildren(...cards);
  get("result-variable").textContent=meta.label+" · "+meta.unit;
  const means=[mean(result.first.rows),mean(result.second.rows),mean(result.rows.map(r=>({value:r.difference})))];
  get("region-trends").replaceChildren(...result.trends.map((t,i)=>{
    const tr=document.createElement("tr"),th=element("th",["Region A","Region B","B − A"][i]);th.scope="row";tr.append(th);
    for(const value of [fmt(means[i],3),fmt(t?.slope,3),t?fmt(t.lower,3)+" to "+fmt(t.upper,3):"—"])tr.append(element("td",value));
    return tr;
  }));
  window.drawARCESComparison(get("compare-chart"),result.rows,meta.label+" ("+meta.unit+")",null);
  get("annual-rows").replaceChildren(...result.rows.map((r,i)=>{
    const tr=document.createElement("tr"),th=element("th",r.year);th.scope="row";tr.append(th);
    for(const value of [fmt(r.a,3),fmt(r.b,3),fmt(r.difference,3),
      fmt(result.first.rows[i].coverage*100,2),fmt(result.second.rows[i].coverage*100,2)])tr.append(element("td",value));
    return tr;
  }));
  get("region-csv").disabled=false;get("region-json").disabled=false;
  get("region-status").textContent="Comparison updated · "+meta.unit+" per decade trends.";
}
get("region-variable").onchange=()=>{cancel();render();};
get("regions-form").onsubmit=e=>{e.preventDefault();cancel();render();};
function download(content,name,type){
  const url=URL.createObjectURL(new Blob([content],{type})),link=document.createElement("a");
  link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
get("region-csv").onclick=()=>{
  if(!result)return;
  download(["year,a,b,b_minus_a,a_area_coverage,b_area_coverage",...result.rows.map((r,i)=>
    [r.year,r.a??"",r.b??"",r.difference??"",result.first.rows[i].coverage??"",result.second.rows[i].coverage??""].join(","))].join("\r\n")+"\r\n","canada-region-comparison.csv","text/csv");
};
get("region-json").onclick=()=>{
  if(!result)return;
  download(JSON.stringify({schema_version:1,software_version:"0.9.0",source:D.source,
    variable_sha256:D.variables[result.variable].sha256,
    method:"WGS84 ellipsoidal rectangular footprint intersections; complete area required; OLS/Newey-West HAC lag 3 approximate t(28)",
    grid:{latitudes:D.latitudes,longitudes:D.longitudes,weightColumns:["latitudeIndex","longitudeIndex","areaKm2"]},...result},null,2)+"\n","canada-region-analysis.json","application/json");
};
render();
})();

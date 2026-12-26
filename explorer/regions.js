(() => {
"use strict";
const R=window.ARCES_REGIONS,D=window.ARCES_DATA,L=window.L,get=id=>document.getElementById(id);
const map=L.map("regions-map",{preferCanvas:true});
map.attributionControl.setPrefix(false);
map.attributionControl.addAttribution('Map: <a href="https://www.naturalearthdata.com/">Natural Earth</a> · <a href="https://leafletjs.com/">Leaflet</a>');
const land=L.geoJSON(window.ARCES_BASEMAP.land,{interactive:false}).addTo(map),lakes=L.geoJSON(window.ARCES_BASEMAP.lakes,{interactive:false}).addTo(map);
function theme(oled){
 land.setStyle({color:oled?"#333":"#435055",fillColor:oled?"#000":"#263338",fillOpacity:1,weight:.8});
 lakes.setStyle({color:oled?"#333":"#354951",fillColor:oled?"#000":"#101a21",fillOpacity:1,weight:.8});
}
theme(document.documentElement.classList.contains("oled"));
document.addEventListener("arces-themechange",e=>theme(e.detail));
const outline=L.geoJSON(D.boundary,{interactive:false,style:{color:"#6492ff",weight:1,fill:false}}).addTo(map);
map.fitBounds(outline.getBounds());L.control.scale({imperial:false}).addTo(map);
const marks=L.layerGroup().addTo(map),keys=["south","west","north","east"],colors={a:"#6492ff",b:"#f4ad61"};
let drawing=null,corner=null,result=null;
function setBounds(key,b){
 keys.forEach(n=>get(key+"-"+n).value=b[n]);
 get("preset-"+key).value=Object.keys(R.presets).find(p=>keys.every(k=>R.presets[p][k]===b[k]))??"custom";
}
function readBounds(key){return Object.fromEntries(keys.map(n=>[n,get(key+"-"+n).valueAsNumber]));}
for(const key of ["a","b"]){
 for(const n of keys){
  const label=document.createElement("label");label.textContent=n[0].toUpperCase()+n.slice(1);
  const input=document.createElement("input");input.type="number";input.step="any";input.required=true;input.id=key+"-"+n;
  input.addEventListener("input",()=>{get("preset-"+key).value="custom";});label.append(input);get("bounds-"+key).append(label);
 }
 setBounds(key,R.presets[key==="a"?"north":"south"]);
 get("preset-"+key).onchange=()=>{const b=R.presets[get("preset-"+key).value];if(b){setBounds(key,b);render();}};
 get("draw-"+key).onclick=()=>{drawing=key;corner=null;get("draw-status").textContent="Region "+key.toUpperCase()+": click the first corner. Escape cancels.";};
}
function cancel(){drawing=null;corner=null;get("draw-status").textContent="Choose Draw region A or B to select opposite corners.";}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&drawing)cancel();});
map.on("click",e=>{
 if(!drawing)return;
 if(!corner){corner=e.latlng;get("draw-status").textContent="Click the opposite corner.";return;}
 const b={south:Math.min(corner.lat,e.latlng.lat),north:Math.max(corner.lat,e.latlng.lat),west:Math.min(corner.lng,e.latlng.lng),east:Math.max(corner.lng,e.latlng.lng)};
 if(!R.valid(b)){get("draw-status").textContent="Select a distinct opposite corner.";return;}
 setBounds(drawing,b);cancel();render();
});
const display=n=>n===null?"—":n.toFixed(3);
function render(){
 const a=readBounds("a"),b=readBounds("b");
 if(!R.valid(a)||!R.valid(b)){get("region-status").textContent="Enter valid ordered bounds. Downloads are disabled until a valid comparison is applied.";get("region-csv").disabled=true;get("region-json").disabled=true;return;}
 result=R.compare(D,a,b);get("region-csv").disabled=false;get("region-json").disabled=false;marks.clearLayers();
 for(const [key,r] of [["a",result.first],["b",result.second]]){
  const b=r.bounds;L.rectangle([[b.south,b.west],[b.north,b.east]],{color:colors[key],weight:2,fillOpacity:.06,interactive:false}).addTo(marks);
 }
 const idsA=new Set(result.first.weights.map(w=>w.id)),idsB=new Set(result.second.weights.map(w=>w.id));
 for(const c of D.cells){const a=idsA.has(c.id),b=idsB.has(c.id);L.circleMarker([c.lat,c.lon],{radius:a||b?4:2,color:a&&b?"#e2eaf4":a?colors.a:b?colors.b:"#63727d",fillOpacity:.85,weight:1,interactive:false}).addTo(marks);}
 get("region-status").textContent=result.first.cellCount&&result.second.cellCount?"Comparison updated.":"One or both regions have no represented cells.";
 get("region-coverage").textContent=[result.first,result.second].map((r,i)=>String.fromCharCode(65+i)+": "+r.cellCount+" cells · "+Math.round(r.areaKm2).toLocaleString()+" km² represented").join(" | ");
 get("region-trends").replaceChildren(...result.trends.map((t,i)=>{
  const tr=document.createElement("tr");for(const value of [["Region A","Region B","B − A"][i],t?display(t.slope):"—",t?display(t.lower)+" to "+display(t.upper):"—"]){const td=document.createElement(tr.children.length?"td":"th");if(!tr.children.length)td.scope="row";td.textContent=value;tr.append(td);}return tr;
 }));
 window.drawARCESComparison(get("compare-chart"),result.rows,"Regional annual mean temperature (°C)",null);
}
get("regions-form").onsubmit=e=>{e.preventDefault();cancel();render();};
function download(content,name,type){const url=URL.createObjectURL(new Blob([content],{type})),link=document.createElement("a");link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
get("region-csv").onclick=()=>download(["year,a_c,b_c,b_minus_a_c,a_area_coverage,b_area_coverage",...result.rows.map((r,i)=>[r.year,r.a??"",r.b??"",r.difference??"",result.first.rows[i].coverage??"",result.second.rows[i].coverage??""].join(","))].join("\r\n")+"\r\n","regional-comparison.csv","text/csv");
get("region-json").onclick=()=>download(JSON.stringify({source_doi:"10.5067/AP1B0BA5PD2K",source_hashes:D.sourceHashes,method:"Spherical rectangular footprint overlap; selected Ontario cells; complete area required; OLS/Newey-West lag 3 t(28)",...result},null,2)+"\n","regional-analysis.json","application/json");
render();
})();

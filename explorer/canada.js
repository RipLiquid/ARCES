(() => {
  "use strict";
  const D=window.ARCES_CANADA;
  const R=window.ARCES_REGIONS;
  const L=window.L;
  const get=id=>document.getElementById(id);
  const units={T2M:"°C",PRECTOTCORR:"mm/day",RH2M:"%",WS10M:"m/s"};
  const labels={T2M:"Temperature",PRECTOTCORR:"Corrected precipitation rate",RH2M:"Relative humidity",WS10M:"Wind speed"};
  const maskLabels={all:"Full administrative area",land:"Mapped land",water:"Mapped water"};
  const map=L.map("canada-map",{preferCanvas:true,crs:L.CRS.Simple,minZoom:-8,maxZoom:1,zoomSnap:.25});
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution('Boundaries: <a href="../docs/CANADA.md">Statistics Canada</a> · <a href="https://leafletjs.com/">Leaflet</a>');
  const layers=new Map();
  const palettes=["#346b9e","#68a9b4","#dfcc85","#dd8152"];
  let shown;
  const fmt=(v,d=2)=>Number.isFinite(v)?v.toFixed(d):"—";
  for(const r of D.regions){
    for(const key of ["a","b"]){
      const option=document.createElement("option");option.value=r.id;option.textContent=r.name;get("canada-"+key).append(option);
    }
    const layer=L.geoJSON(r.displayLambert,{style:{weight:1,fillOpacity:.85}}).addTo(map);
    layer.on("click",()=>{get("canada-a").value=r.id;render();});
    layers.set(r.id,layer);
  }
  get("canada-a").value="35";get("canada-b").value="59";
  map.fitBounds(L.featureGroup([...layers.values()]).getBounds(),{padding:[12,12]});
  get("canada-digital").addEventListener("change",()=>{
    for(const r of D.regions){
      const layer=layers.get(r.id);
      layer.clearLayers();
      layer.addData(get("canada-digital").checked?r.administrativeLambert:r.displayLambert);
    }
    map.fitBounds(L.featureGroup([...layers.values()]).getBounds(),{padding:[12,12]});
    render();
  });
  function makeRows(region,mask,variable){
    const data=region.masks[mask];
    return {id:region.id,name:region.name,areaKm2:data.areaKm2,cellCount:data.cellCount,rows:D.years.map((year,i)=>({year,value:data.variables[variable].annual[i],coverage:data.variables[variable].coverage[i]}))};
  }
  function element(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}
  function render(){
    const variable=get("canada-variable").value,mask=get("canada-mask").value,index=Number(get("canada-year").value);
    const a=makeRows(D.regions.find(r=>r.id===get("canada-a").value),mask,variable);
    const b=makeRows(D.regions.find(r=>r.id===get("canada-b").value),mask,variable);
    const rows=D.years.map((year,i)=>({year,a:a.rows[i].value,b:b.rows[i].value,difference:a.rows[i].value===null||b.rows[i].value===null?null:b.rows[i].value-a.rows[i].value}));
    const trends=[R.trend(a.rows),R.trend(b.rows),R.trend(rows.map(r=>({year:r.year,value:r.difference})))];
    shown={variable,mask,unit:units[variable],a,b,rows,trends};
    const all=D.regions.flatMap(r=>r.masks[mask].variables[variable].annual).filter(Number.isFinite);
    const low=Math.min(...all),high=Math.max(...all);
    for(const r of D.regions){
      const value=r.masks[mask].variables[variable].annual[index];
      const ratio=Math.max(0,Math.min(3,Math.floor(4*(value-low)/Math.max(high-low,1e-9))));
      const layer=layers.get(r.id);
      layer.setStyle({color:r.id===a.id?"#a8c1ff":r.id===b.id?"#f4ad61":"#263238",weight:r.id===a.id||r.id===b.id?2.5:1,fillColor:Number.isFinite(value)?palettes[ratio]:"#63727d"});
      const tip=element("span",r.name+" · "+fmt(value)+" "+units[variable]);
      if(layer.getTooltip())layer.setTooltipContent(tip);else layer.bindTooltip(tip);
    }
    get("canada-legend-title").textContent=labels[variable]+" ("+units[variable]+")";
    get("canada-gradient").style.background="linear-gradient(to right,"+palettes.join(",")+")";
    get("canada-low").textContent=fmt(low);get("canada-high").textContent=fmt(high);
    get("canada-year-label").textContent=D.years[index];
    get("canada-map-status").textContent=a.name+" · "+fmt(rows[index].a)+" "+units[variable];
    const means=[a.rows.map(r=>r.value),b.rows.map(r=>r.value),rows.map(r=>r.difference)].map(v=>v.every(Number.isFinite)?v.reduce((s,x)=>s+x,0)/v.length:null);
    get("canada-table").replaceChildren(...[a,b,{name:"B − A",areaKm2:null}].map((r,i)=>{
      const tr=document.createElement("tr"),t=trends[i];const th=element("th",r.name);th.scope="row";tr.append(th);
      for(const value of [fmt(means[i]),fmt(r.areaKm2,0),fmt(t?.slope),t?fmt(t.lower)+" to "+fmt(t.upper):"—"])tr.append(element("td",value));return tr;
    }));
    get("canada-chart-a").textContent=a.name;get("canada-chart-b").textContent=b.name;
    window.drawARCESComparison(get("compare-chart"),rows,labels[variable]+" ("+units[variable]+")",null);
  }
  for(const id of ["canada-variable","canada-mask","canada-a","canada-b","canada-year"])get(id).addEventListener("input",render);
  function download(content,name,type){const url=URL.createObjectURL(new Blob([content],{type}));const link=document.createElement("a");link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  get("canada-csv").onclick=()=>download(["year,a,b,b_minus_a,a_area_coverage,b_area_coverage",...shown.rows.map((r,i)=>[r.year,r.a??"",r.b??"",r.difference??"",shown.a.rows[i].coverage,shown.b.rows[i].coverage].join(","))].join("\r\n")+"\r\n","canadian-comparison.csv","text/csv");
  get("canada-json").onclick=()=>download(JSON.stringify({
    schema_version:1,source:D.source,...shown,
    grid:{latitudes:D.latitudes,longitudes:D.longitudes,weightColumns:["latitudeIndex","longitudeIndex","allAreaKm2","landAreaKm2"],
      regions:[shown.a.id,shown.b.id].map(id=>({id,weights:D.regions.find(r=>r.id===id).weights}))}
  },null,2)+"\n","canadian-analysis.json","application/json");
  get("canada-report").onclick=()=>{
    const report=document.implementation.createHTMLDocument("ARCES Canadian climate research");
    function add(tag,text){const e=report.createElement(tag);e.textContent=text;report.body.append(e);}
    const style=report.createElement("style");style.textContent="body{font:16px system-ui,sans-serif;max-width:900px;margin:40px auto;padding:0 20px;color:#192631}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #cad4dd;padding:8px;text-align:right}svg{width:100%;height:auto}svg text{fill:#344651;font:12px sans-serif}svg .grid{stroke:#cbd5df}svg path{fill:none;stroke-width:2px}.series-a{stroke:#3974c6}.series-b{stroke:#db8620;stroke-dasharray:4 2}circle.series-a{fill:#3974c6}circle.series-b{fill:#db8620}h1{color:#173d64}";report.head.append(style);
    const meta=report.createElement("meta");
    meta.setAttribute("http-equiv","Content-Security-Policy");
    meta.setAttribute("content","default-src 'none'; style-src 'unsafe-inline'");
    report.head.prepend(meta);
    add("h1","ARCES Canadian climate comparison");
    add("p",shown.a.name+" compared with "+shown.b.name+" · 1995–2024");
    add("p",labels[shown.variable]+" ("+shown.unit+") · "+maskLabels[shown.mask]);
    const table=report.importNode(get("canada-table").closest("table"),true);report.body.append(table);
    add("h2","Annual series");add("p","Blue: "+shown.a.name+" · Amber: "+shown.b.name+" · "+shown.unit);
    report.body.append(report.importNode(get("compare-chart"),true));
    add("h2","Annual values and represented-area coverage");
    const annual=report.createElement("table");
    const header=report.createElement("tr");
    for(const name of ["Year","A","B","B − A","A coverage (%)","B coverage (%)"]){
      const cell=report.createElement("th");cell.textContent=name;header.append(cell);
    }
    annual.append(header);
    shown.rows.forEach((row,i)=>{
      const tr=report.createElement("tr");
      for(const value of [row.year,fmt(row.a),fmt(row.b),fmt(row.difference),fmt(shown.a.rows[i].coverage*100,1),fmt(shown.b.rows[i].coverage*100,1)]){
        const td=report.createElement("td");td.textContent=value;tr.append(td);
      }
      annual.append(tr);
    });
    report.body.append(annual);
    add("h2","Methodology and limitations");
    add("p","Native 0.5° × 0.625° grid intersection areas in a WGS84 cylindrical equal-area projection (30° standard parallel). A complete represented area is required for each annual mean. Trends use OLS and approximate Newey-West HAC lag 3 intervals over 30 years. The mapped water mask is the administrative area minus cartographic land with mapped Natural Earth lakes removed. Reanalysis values represent grid footprints; estimates do not resolve sub-grid land/water climate.");
    add("h2","Sources");
    add("p","NASA POWER annual MERRA-2 UTC dataset, "+D.source.power);
    add("p","Statistics Canada, 2021 Census digital and cartographic province and territory boundary files. Natural Earth 1:10m lakes, public domain.");
    add("p","POWER metadata SHA-256: "+D.source.power_sha256[".zmetadata"]);
    for(const [name,hash] of Object.entries(D.source.boundary_sha256))add("p",name+" SHA-256: "+hash);
    add("p","Generated by ARCES v0.8.0 preview. Download the analysis JSON alongside this report to preserve input checksums and annual series.");
    download("<!doctype html>"+new XMLSerializer().serializeToString(report.documentElement),"arces-canadian-research.html","text/html");
  };
  render();
})();

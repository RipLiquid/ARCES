/* Present the preserved Ontario exports; no extraction or inference is run here. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  try {
    let oled = false;
    try { oled=localStorage.getItem("arces-oled-mode")==="true"; } catch { /* Local file storage is optional. */ }
    document.documentElement.classList.toggle("oled",oled);
    $("case-oled").checked=oled;
    $("case-oled").addEventListener("change",event => {
      document.documentElement.classList.toggle("oled",event.target.checked);
      try { localStorage.setItem("arces-oled-mode",String(event.target.checked)); } catch { /* Keep the switch usable. */ }
    });
    if (!window.ARCES_DATA || !window.ARCES) throw new Error("Keep the case study with its local data and script files.");
    const D=window.ARCES_DATA, C=window.ARCES;
    const fitted=D.cells.filter(cell => C.valid(cell.slope));
    const crossing=fitted.filter(C.includesZero).length, excluding=fitted.length-crossing;
    const fmt=(value,digits=3) => C.valid(value) ? value.toFixed(digits) : "Unavailable";
    const signed=value => C.valid(value) ? (value>0 ? "+" : "")+value.toFixed(3) : "Unavailable";
    $("record-cells").textContent=D.cells.length;
    $("record-months").textContent=D.metadata.input_file_count;
    const counts=D.cells.map(cell=>cell.completeYears);
    $("record-years").textContent=Math.min(...counts)===Math.max(...counts) ? counts[0] : `${Math.min(...counts)}–${Math.max(...counts)}`;
    $("record-gaps").textContent=Math.max(...D.cells.map(cell => cell.absentMonths+cell.missingMonths));
    $("range-low").textContent=signed(Math.min(...fitted.map(cell=>cell.slope)));
    $("range-high").textContent=signed(Math.max(...fitted.map(cell=>cell.slope)));
    $("crossing-count").textContent=crossing; $("excluding-count").textContent=excluding;
    $("crossing-percent").textContent=(crossing/fitted.length*100).toFixed(1)+"%";
    $("excluding-percent").textContent=(excluding/fitted.length*100).toFixed(1)+"%";
    $("interval-includes").style.width=(crossing/fitted.length*100)+"%";
    $("interval-excludes").style.width=(excluding/fitted.length*100)+"%";
    document.querySelector(".interval-bar").setAttribute("aria-label",`${crossing} approximate intervals include zero; ${excluding} exclude zero. No multiple-comparison adjustment.`);
    $("case-run-version").textContent=`Source run: ARCES ${D.metadata.software_version}, preserved unchanged with its original version. ${D.metadata.start_month} through ${D.metadata.end_month}.`;

    const svg=(parent,tag,attrs,text) => {
      const element=document.createElementNS("http://www.w3.org/2000/svg",tag);
      Object.entries(attrs).forEach(([key,value])=>element.setAttribute(key,String(value)));
      if (text!==undefined) element.textContent=text;
      parent.append(element); return element;
    };
    // Display-only local equirectangular projection. Selection uses the original
    // C++ output, not this projection or the rendered outline.
    const bounds=D.metadata.bounds, cosine=Math.cos((bounds.south+bounds.north)/2*Math.PI/180);
    const width=(bounds.east-bounds.west)*cosine, height=bounds.north-bounds.south;
    const scale=Math.min(470/width,390/height);
    const project=([lon,lat])=>[260+((lon-(bounds.west+bounds.east)/2)*cosine)*scale,220-(lat-(bounds.south+bounds.north)/2)*scale];
    function geometryPath(geometry) {
      const polygons=geometry.type==="Polygon" ? [geometry.coordinates] : geometry.type==="MultiPolygon" ? geometry.coordinates : [];
      return polygons.flatMap(polygon=>polygon.map(ring=>ring.map((point,i)=>{ const p=project(point); return (i ? "L" : "M")+p[0].toFixed(2)+","+p[1].toFixed(2); }).join("")+"Z")).join("");
    }
    const features=D.boundary.type==="FeatureCollection" ? D.boundary.features : D.boundary.type==="Feature" ? [D.boundary] : [{geometry:D.boundary}];
    features.forEach(feature => svg($("case-map"),"path",{d:geometryPath(feature.geometry),fill:"none",stroke:"#6492FF","stroke-opacity":.55,"stroke-width":.7}));
    const range=C.domain(D,"trend");
    $("case-map-low").textContent=range[0].toFixed(1); $("case-map-high").textContent="+"+range[1].toFixed(1);
    D.cells.forEach(cell=>{ const [cx,cy]=project([cell.lon,cell.lat]); const dot=svg($("case-map"),"circle",{cx,cy,r:3.6,fill:C.color(cell.slope,range,"trend"),stroke:C.includesZero(cell) ? "#101820" : "none","stroke-width":1.1}); svg(dot,"title",{},`${cell.lat}, ${cell.lon}: ${signed(cell.slope)} °C/decade`); });

    const samples=[
      ["Southern Ontario",{lat:43.65,lon:-79.38}],
      ["Near Thunder Bay",{lat:48.38,lon:-89.25}],
      ["Near Fort Severn",{lat:55.98,lon:-87.63}],
    ].map(([label,point])=>({label,cell:C.nearest(D.cells,point)}));
    samples.forEach(({label,cell})=>{ const option=document.createElement("option"); option.value=cell.id; option.textContent=label; $("case-cell").append(option); });
    function renderRecord() {
      const {cell}=samples.find(sample=>sample.cell.id===$("case-cell").value);
      $("case-location").textContent=`Selected centre: ${cell.lat.toFixed(3)}° N, ${Math.abs(cell.lon).toFixed(3)}° W. Grid-cell estimate, not a station measurement.`;
      $("case-cell-id").textContent=cell.id;
      $("case-slope").textContent=signed(cell.slope)+" °C/decade";
      $("case-interval").textContent=`[${fmt(cell.lower)}, ${fmt(cell.upper)}] °C/decade`;
      $("case-cell-link").href=`index.html?layer=trend&cell=${encodeURIComponent(cell.id)}`;
      const chart=$("case-chart"); chart.replaceChildren();
      svg(chart,"title",{id:"annual-title"},`Annual mean temperatures at ${cell.lat}, ${cell.lon}`);
      svg(chart,"desc",{id:"annual-description"},`${cell.completeYears} complete annual means from ${D.years[0]} to ${D.years.at(-1)}. Trend ${signed(cell.slope)} degrees Celsius per decade. Missing years are gaps.`);
      const valid=cell.annual.flatMap((value,i)=>C.valid(value) ? [{value,year:D.years[i]}] : []);
      if (!valid.length) { svg(chart,"text",{x:360,y:150,"text-anchor":"middle",class:"case-axis"},"No complete annual means"); return; }
      const lo=Math.floor(Math.min(...valid.map(p=>p.value)))-.5, hi=Math.ceil(Math.max(...valid.map(p=>p.value)))+.5;
      const x=year=>50+(year-D.years[0])/Math.max(1,D.years.at(-1)-D.years[0])*644;
      const y=value=>260-(value-lo)/(hi-lo)*230;
      for(let i=0;i<5;i++){const value=lo+(hi-lo)*i/4;svg(chart,"line",{x1:50,x2:694,y1:y(value),y2:y(value),class:"case-grid"});svg(chart,"text",{x:38,y:y(value)+4,"text-anchor":"end",class:"case-axis"},value.toFixed(1)+"°");}
      [D.years[0],2000,2010,2020,D.years.at(-1)].filter((year,i,arr)=>year>=D.years[0]&&year<=D.years.at(-1)&&arr.indexOf(year)===i).forEach(year=>svg(chart,"text",{x:x(year),y:289,"text-anchor":"middle",class:"case-axis"},year));
      let path="", previous=false;
      cell.annual.forEach((value,i)=>{if(!C.valid(value)){previous=false;return;} path+=(previous?"L":"M")+x(D.years[i])+","+y(value)+" ";previous=true;});
      svg(chart,"path",{d:path,class:"case-annual"});
      if(C.valid(cell.slope)){
        const meanYear=valid.reduce((sum,p)=>sum+p.year,0)/valid.length;
        const mean=valid.reduce((sum,p)=>sum+p.value,0)/valid.length;
        const fit=year=>mean+cell.slope/10*(year-meanYear);
        svg(chart,"line",{x1:x(valid[0].year),x2:x(valid.at(-1).year),y1:y(fit(valid[0].year)),y2:y(fit(valid.at(-1).year)),class:"case-fit"});
      }
      valid.forEach(({year,value})=>{const point=svg(chart,"circle",{cx:x(year),cy:y(value),r:3,fill:"#6492FF"});svg(point,"title",{},`${year}: ${value.toFixed(2)} °C`);});
    }
    $("case-cell").addEventListener("change",renderRecord); renderRecord();
  } catch(error) { $("case-error").hidden=false; $("case-error").textContent="Interactive figures could not load: "+error.message; console.error(error); }
})();

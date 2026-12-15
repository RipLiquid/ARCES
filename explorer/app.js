/* ARCES Climate Explorer. All map geometry and observations are local assets. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  try {
    if (!window.L || !window.ARCES || !window.ARCES_DATA || !window.ARCES_BASEMAP) throw new Error("A local explorer asset is missing. Keep the explorer folder and vendor files together.");
    const D = window.ARCES_DATA, C = window.ARCES;
    if (D.schemaVersion !== 1 || !D.cells.length || !D.years.length) throw new Error("Unsupported or empty explorer dataset.");
    D.cells.forEach(cell => { cell.referenceMean = C.referenceMean(D.years, cell.annual); });
    const annualLayer = value => value === "temperature" || value === "anomaly";
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let layer = "temperature", yearIndex = D.years.length - 1, selected = null, timer = null;
    const ranges = Object.fromEntries(["temperature", "anomaly", "trend", "coverage"].map(key => [key, C.domain(D, key)]));
    const places = C.places;
    const contexts = new Map(D.cells.map(cell => [cell.id, C.placeContext(cell)]));
    const fmt = (n, digits = 2) => C.valid(n) ? n.toFixed(digits) : "Unavailable";
    const signed = (n, digits = 3) => {
      const rounded = Number(n.toFixed(digits));
      return (rounded > 0 ? "+" : "") + rounded.toFixed(digits);
    };
    const coordinates = cell => `${Math.abs(cell.lat).toFixed(3)}° ${cell.lat < 0 ? "S" : "N"}, ${Math.abs(cell.lon).toFixed(3)}° ${cell.lon < 0 ? "W" : "E"}`;
    $("cell-count").textContent = D.cells.length;
    $("year-count").textContent = D.years.length;
    $("chart-window").textContent = `${D.years[0]}–${D.years.at(-1)}`;
    $("year").max = D.years.length - 1;
    $("year").value = yearIndex;
    D.years.forEach((year, index) => {
      if (index === 0 || index === D.years.length - 1 || (year % 5 === 0 && index > 1 && index < D.years.length - 2)) {
        const tick = document.createElement("span"); tick.textContent = year; $("year-ticks").append(tick);
      }
    });
    places.forEach(([name]) => { const option = document.createElement("option"); option.value = name; $("places").append(option); });
    $("provenance").textContent = `Source run: ARCES ${D.metadata.software_version}. ${D.metadata.input_file_count} input files; ${D.metadata.start_month} through ${D.metadata.end_month}. NASA MERRA-2 user-supplied exports; not independently authenticated.`;
    $("boundary-credit").textContent = D.attribution.attribution;

    const map = L.map("map", {zoomControl:false, minZoom:3, maxZoom:11, zoomSnap:0.25,
      attributionControl:false, preferCanvas:true, zoomAnimation:!reduced, fadeAnimation:!reduced});
    map.createPane("land"); map.getPane("land").style.zIndex = 200;
    map.createPane("lakes"); map.getPane("lakes").style.zIndex = 210;
    map.createPane("outline"); map.getPane("outline").style.zIndex = 300;
    map.createPane("places"); map.getPane("places").style.zIndex = 450; map.getPane("places").style.pointerEvents = "none";
    const quiet = {interactive:false, smoothFactor:1.2};
    const land = L.geoJSON(window.ARCES_BASEMAP.land, {...quiet, pane:"land", style:{color:"#435055",weight:0.8,fillColor:"#263338",fillOpacity:1}}).addTo(map);
    const lakes = L.geoJSON(window.ARCES_BASEMAP.lakes, {...quiet, pane:"lakes", style:{color:"#354951",weight:0.8,fillColor:"#101a21",fillOpacity:1}}).addTo(map);
    const graticule = L.layerGroup().addTo(map);
    for (let lat=30;lat<=70;lat+=5) L.polyline([[lat,-130],[lat,-50]],{color:"#70888d",opacity:.09,weight:1,interactive:false,pane:"land"}).addTo(graticule);
    for (let lon=-130;lon<=-50;lon+=5) L.polyline([[30,lon],[70,lon]],{color:"#70888d",opacity:.09,weight:1,interactive:false,pane:"land"}).addTo(graticule);
    const outline = L.geoJSON(D.boundary,{...quiet,pane:"outline",style:{color:"#6492FF",opacity:.8,weight:1.1,fillColor:"#6492FF",fillOpacity:.025}}).addTo(map);
    function applyOled(enabled) {
      land.setStyle({color:enabled ? "#303030" : "#435055", fillColor:enabled ? "#000000" : "#263338"});
      lakes.setStyle({color:enabled ? "#242424" : "#354951", fillColor:enabled ? "#000000" : "#101a21"});
      outline.setStyle({fillOpacity:enabled ? 0 : .025});
    }
    applyOled(document.documentElement.classList.contains("oled"));
    document.addEventListener("arces-themechange", event => applyOled(event.detail));
    function labelIcon(text, className) {
      const label = document.createElement("span");
      label.className = className;
      label.textContent = text;
      return L.divIcon({className:"", html:label, iconSize:[0,0]});
    }
    const labels = L.layerGroup().addTo(map);
    const placeMarkers = places.map(([name,lat,lon],index) => ({name,marker:L.marker([lat,lon],{interactive:false,keyboard:false,pane:"places",icon:labelIcon(name,`place-label ${index === 0 || index === 1 ? "major" : ""}`)})}));
    function updateLabels() {
      const important = ["Toronto","Ottawa","Thunder Bay","Kenora","Fort Severn","Moosonee","Winnipeg","Montréal","Chicago"];
      const regional = ["Attawapiskat", "Red Lake", "Hearst", "Sudbury", "North Bay", "Sault Ste. Marie", "London", "Windsor", "Kingston"];
      placeMarkers.forEach(({name,marker}) => {
        if (map.getZoom() >= 8 || important.includes(name) || (map.getZoom() >= 6.5 && regional.includes(name))) labels.addLayer(marker);
        else labels.removeLayer(marker);
      });
    }
    [["ONTARIO",51.2,-87],["QUÉBEC",49,-73],["MANITOBA",53,-98],["UNITED STATES",41,-91]].forEach(([name,lat,lon]) => L.marker([lat,lon],{interactive:false,keyboard:false,pane:"places",icon:labelIcon(name,"region-label")}).addTo(labels));
    [["HUDSON BAY",57,-83],["LAKE SUPERIOR",47.6,-87],["LAKE HURON",44.8,-82.5],["LAKE ONTARIO",43.6,-77.8]].forEach(([name,lat,lon]) => L.marker([lat,lon],{interactive:false,keyboard:false,pane:"places",icon:labelIcon(name,"water-label")}).addTo(labels));
    function fit() {
      map.invalidateSize();
      const narrow = matchMedia("(max-width: 860px)").matches;
      map.fitBounds(outline.getBounds(), {
        paddingTopLeft: narrow ? [18, 55] : [36, 118],
        paddingBottomRight: narrow ? [50, 14] : [220, 32],
        animate: false,
      });
    }
    fit();
    updateLabels();
    const scale = L.control.scale({imperial: false, maxWidth: 78}).addTo(map);
    $("map-scale").append(scale.getContainer());
    const points = new Map();
    D.cells.forEach(cell => {
      const point = L.circleMarker([cell.lat,cell.lon],{radius:5.5,weight:.6,color:"#15252a",fillOpacity:.9,bubblingMouseEvents:false}).addTo(map);
      point.bindTooltip(() => tooltipContent(cell), {direction:"top", offset:[0,-9], className:"grid-tooltip"});
      point.on("click", () => {
        select(cell);
        $("map-status").textContent = `${contexts.get(cell.id).title}. Grid centre ${coordinates(cell)}. ${displayValue(cell)}.`;
      });
      points.set(cell.id,point);
    });
    // Keyboard-accessible location search and year controls also select each cell.
    function displayValue(cell) {
      const value = C.valueFor(cell,layer,yearIndex);
      if (value === null) return "Unavailable";
      if (layer === "trend") return `${signed(value)} °C/decade`;
      if (layer === "coverage") return `${value} complete years`;
      return `${layer === "anomaly" ? signed(value, 2) : fmt(value)} °C`;
    }
    function tooltipContent(cell) {
      const context = contexts.get(cell.id);
      const content = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = context.title;
      const location = document.createElement("span");
      location.textContent = context.distanceLabel;
      const reading = document.createElement("span");
      reading.className = "tooltip-reading";
      reading.textContent = `${coordinates(cell)} · ${displayValue(cell)}`;
      content.append(title, location, reading);
      return content;
    }

    function updatePoints() {
      const opacity = Number($("opacity").value) / 100;
      const radius = Math.max(4, Math.min(10, 5.5 + (map.getZoom() - 5) * 1.1));
      D.cells.forEach(cell => {
        const unavailable = C.valueFor(cell,layer,yearIndex) === null;
        const uncertain = layer === "trend" && $("show-uncertainty").checked && C.includesZero(cell);
        const active = selected?.id === cell.id;
        const point = points.get(cell.id);
        if (point.isTooltipOpen()) point.getTooltip().update();
        point.setStyle({fillColor:C.color(C.valueFor(cell,layer,yearIndex),ranges[layer],layer),
          fillOpacity:opacity, color:active ? "#ffffff" : unavailable ? "#d9e2e6" : uncertain ? "#112028" : "#24353a",
          weight:active ? 2.8 : uncertain ? 1.8 : .6, dashArray:unavailable ? "2 2" : null}).setRadius(active ? radius + 3 : radius);
      });
      if (selected) points.get(selected.id).bringToFront();
    }
    function updateLegend() {
      const range = ranges[layer];
      $("legend-title").textContent = {temperature:"Annual mean",anomaly:"Annual anomaly",trend:"Temperature trend",coverage:"Complete annual records"}[layer];
      $("legend-unit").textContent = {temperature:"°C",anomaly:"°C",trend:"°C / decade",coverage:"years"}[layer];
      $("legend-gradient").style.background = "linear-gradient(to right," + Array.from({length:11},(_,i) => C.color(range[0]+(range[1]-range[0])*i/10,range,layer)).join(",") + ")";
      ["low","middle","high"].forEach((key,i) => { const tick=range[0]+(range[1]-range[0])*i/2; $("legend-"+key).textContent = layer === "trend" ? tick.toFixed(1) : layer === "anomaly" ? signed(tick, 0) : String(tick); });
      $("legend-note").textContent = layer === "temperature" ? `One fixed scale across all ${D.years.length} years.` : layer === "trend" ? "Dark outline: approximate 95% interval includes zero." : "All 12 valid months required per year.";
      if (layer === "anomaly") $("legend-note").textContent = `Difference from each centre’s ${C.referenceLabel} mean. Same scale across all years.`;
      if (layer === "trend" && !$("show-uncertainty").checked) $("legend-note").textContent = "Interval outlines hidden. See cell details.";
    }
    function svg(tag, attrs, text) {
      const el = document.createElementNS("http://www.w3.org/2000/svg",tag);
      Object.entries(attrs).forEach(([key,value]) => el.setAttribute(key,String(value)));
      if (text !== undefined) el.textContent = text;
      $("chart").append(el); return el;
    }
    function chart() {
      $("chart").replaceChildren();
      const anomaly = layer === "anomaly";
      const heading = anomaly ? "Annual anomaly" : "Annual temperature";
      const series = anomaly ? D.years.map((_, index) => C.valueFor(selected, layer, index)) : selected.annual;
      const values = series.filter(C.valid);
      $("chart-heading").textContent = heading;
      svg("title",{id:"chart-title"},`${heading} at ${coordinates(selected)}`);
      const current = series[yearIndex];
      const description = anomaly ? `Differences from the ${C.referenceLabel} reference mean.` : "Complete annual means.";
      svg("desc",{id:"chart-desc"},`${description} Missing years are gaps. Selected year ${D.years[yearIndex]}, ${C.valid(current) ? fmt(current) + " degrees Celsius" : "unavailable"}.`);
      if (!values.length) {
        svg("text",{x:150,y:70,"text-anchor":"middle",class:"chart-label"},anomaly ? "Reference period incomplete" : "No complete annual means");
        return;
      }
      const lo = anomaly ? ranges.anomaly[0] : Math.floor(Math.min(...values));
      const hi = anomaly ? ranges.anomaly[1] : Math.max(lo + 1, Math.ceil(Math.max(...values)));
      const x = i => 30 + i / Math.max(1,D.years.length-1) * 258;
      const y = value => 104 - (value-lo)/(hi-lo)*85;
      [lo,(lo+hi)/2,hi].forEach(value => {
        svg("line",{x1:30,x2:288,y1:y(value),y2:y(value),class:anomaly && value === 0 ? "chart-zero" : "chart-grid"});
        svg("text",{x:23,y:y(value)+3,"text-anchor":"end",class:"chart-label"},(anomaly ? signed(value,0) : fmt(value,0))+"°");
      });
      let path = "", previousValid = false;
      series.forEach((value,i) => { if (!C.valid(value)) { previousValid=false; return; } path += `${previousValid ? "L" : "M"}${x(i)},${y(value)} `; previousValid=true; });
      svg("path",{d:path,class:"chart-line"});
      if (C.valid(current)) {
        svg("line",{x1:x(yearIndex),x2:x(yearIndex),y1:15,y2:108,stroke:"#aec5bd","stroke-opacity":.35});
        svg("circle",{cx:x(yearIndex),cy:y(current),r:4,class:"chart-dot"});
      }
      svg("text",{x:30,y:124,class:"chart-label"},D.years[0]);
      svg("text",{x:288,y:124,"text-anchor":"end",class:"chart-label"},D.years.at(-1));
    }
    function updateDetail() {
      if (!selected) return;
      const reading = displayValue(selected);
      $("cell-value").textContent = reading;
      $("map-selection-reading").textContent = `${reading} · ${coordinates(selected)}`;
      $("cell-value-label").textContent = layer === "temperature" ? `Annual mean · ${D.years[yearIndex]}` : layer === "trend" ? `OLS trend · ${D.years[0]}–${D.years.at(-1)}` : "Years with all 12 valid months";
      if (layer === "anomaly") $("cell-value-label").textContent = `Annual anomaly · ${D.years[yearIndex]}`;
      $("reference-stat").hidden = layer !== "anomaly";
      $("reference-label").textContent = `${C.referenceLabel} reference mean`;
      $("reference-value").textContent = C.valid(selected.referenceMean) ? `${fmt(selected.referenceMean)} °C` : "Unavailable";
      $("trend-value").textContent = C.valid(selected.slope) ? `${signed(selected.slope)} °C/decade` : "Unavailable";
      $("interval-value").textContent = C.valid(selected.lower) && C.valid(selected.upper) ? `[${fmt(selected.lower,3)}, ${fmt(selected.upper,3)}]` : "Unavailable";
      $("coverage-value").textContent = `${selected.completeYears} / ${D.years.length}`;
      $("uncertainty-note").textContent = C.valid(selected.slope) ? (C.includesZero(selected) ? "Approximate interval includes zero. The trend’s direction is uncertain at this cell." : "Approximate interval excludes zero. No adjustment for multiple comparisons.") : selected.reason || "Insufficient data for a trend.";
      chart();
    }
    function select(cell) {
      if (selected?.id !== cell.id) {
        const context = contexts.get(cell.id);
        $("cell-id").textContent = cell.id;
        $("coordinate").textContent = coordinates(cell);
        $("cell-heading").textContent = context.title;
        $("map-place").textContent = context.title;
        $("cell-place-distance").textContent = context.distanceLabel;
        $("map-place-distance").textContent = context.distanceLabel;
        if (selected && !reduced) {
          $("place-context").animate([
            {opacity:.55, transform:"translateY(3px)"},
            {opacity:1, transform:"translateY(0)"},
          ], {duration:190, easing:"ease-out"});
        }
      }
      selected = cell;
      updateDetail();
      updatePoints();
    }
    function stop() {
      clearInterval(timer); timer=null;
      $("play").setAttribute("aria-pressed","false"); $("play").setAttribute("aria-label",layer === "anomaly" ? "Play annual anomalies" : "Play annual temperatures"); $("play").firstElementChild.textContent="▶";
    }
    function renderYear(announce = true) {
      $("year").value=yearIndex;
      const year=D.years[yearIndex];
      $("selected-year").textContent = annualLayer(layer) ? year : `${D.years[0]}–${D.years.at(-1)}`;
      $("year").setAttribute("aria-valuetext",String(year));
      $("map-title").replaceChildren(document.createTextNode(D.metadata.boundary_feature || "Selected region"));
      const date=document.createElement("span"); date.textContent = " " + (annualLayer(layer) ? year : `${D.years[0]}–${D.years.at(-1)}`); $("map-title").append(date);
      updateDetail(); updatePoints();
      if (announce) $("map-status").textContent = `${layer === "temperature" ? "Annual temperature " + year : layer === "anomaly" ? "Annual anomaly " + year : layer + " layer"}, ${D.cells.length} selected centres.`;
    }
    function changeLayer(value) {
      layer=value; stop();
      document.querySelectorAll("[data-layer]").forEach(button => button.setAttribute("aria-pressed",String(button.dataset.layer===layer)));
      const annual=annualLayer(layer);
      $("year").disabled=!annual; $("play").disabled=!annual; $("speed").disabled=!annual;
      $("timeline-mode").textContent=layer === "anomaly" ? "ANNUAL ANOMALY" : annual ? "ANNUAL MEAN" : "FULL PERIOD";
      $("selected-year").style.fontSize=annual ? "" : "18px";
      $("map-kicker").textContent={temperature:"ANNUAL MEAN TEMPERATURE",anomaly:"ANNUAL TEMPERATURE ANOMALY",trend:"LONG-TERM TEMPERATURE TREND",coverage:"DATA COMPLETENESS"}[layer];
      $("map-subtitle").textContent={temperature:`A ${D.years.length}-year record, one year at a time.`,anomaly:`Relative to each centre’s ${C.referenceLabel} mean.`,trend:"Per-cell estimates in degrees Celsius per decade.",coverage:"Complete years available at each grid centre."}[layer];
      updateLegend(); renderYear();
    }
    function play() {
      stop(); if (!annualLayer(layer)) return;
      if (yearIndex === D.years.length-1) { yearIndex=0; renderYear(false); }
      $("play").setAttribute("aria-pressed","true"); $("play").setAttribute("aria-label",layer === "anomaly" ? "Pause annual anomalies" : "Pause annual temperatures"); $("play").firstElementChild.textContent="Ⅱ";
      timer=setInterval(() => { if (yearIndex >= D.years.length-1) { stop(); return; } yearIndex++; renderYear(false); if (yearIndex === D.years.length-1) { stop(); $("map-status").textContent="Playback finished at "+D.years.at(-1); } },Number($("speed").value));
    }
    $("play").addEventListener("click",() => timer ? stop() : play());
    $("speed").addEventListener("change",() => { if (timer) { stop(); play(); } });
    $("year").addEventListener("input",() => { stop(); yearIndex=Number($("year").value); renderYear(); });
    document.addEventListener("visibilitychange",() => { if (document.hidden) stop(); });
    document.querySelectorAll("[data-layer]").forEach(button => button.addEventListener("click",() => changeLayer(button.dataset.layer)));
    $("zoom-in").onclick=() => map.zoomIn(); $("zoom-out").onclick=() => map.zoomOut(); $("reset-map").onclick=fit;
    map.on("zoomend",() => { updatePoints(); updateLabels(); });
    $("layers").onclick=() => { const open=$("layer-options").hidden; $("layer-options").hidden=!open; $("layers").setAttribute("aria-expanded",String(open)); };
    document.addEventListener("keydown",event => { if (event.key === "Escape") { $("layer-options").hidden=true; $("layers").setAttribute("aria-expanded","false"); } });
    $("show-boundary").onchange=event => event.target.checked ? outline.addTo(map) : map.removeLayer(outline);
    $("show-labels").onchange=event => event.target.checked ? labels.addTo(map) : map.removeLayer(labels);
    $("show-uncertainty").onchange=() => { updatePoints(); updateLegend(); };
    $("opacity").oninput=() => { $("opacity-value").textContent=$("opacity").value+"%"; updatePoints(); };
    $("fullscreen").onclick=async () => {
      try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
      catch { $("map-status").textContent="Fullscreen is unavailable in this browser."; }
    };
    document.addEventListener("fullscreenchange",() => { map.invalidateSize(); $("fullscreen").setAttribute("aria-label",document.fullscreenElement ? "Exit fullscreen" : "Enter fullscreen"); });
    $("search-form").onsubmit=event => {
      event.preventDefault();
      const match = C.findPoint(D.cells, $("search").value);
      if (!match) {
        $("search-message").textContent = "Enter a listed place, grid ID, or latitude and longitude.";
        return;
      }
      const {cell, query, distanceKm} = match;
      select(cell);
      map.setView([cell.lat, cell.lon], 7, {animate: !reduced});
      $("search-message").textContent = query === cell.id
        ? `Grid centre ${cell.id} selected.`
        : `Nearest selected centre is ${distanceKm.toFixed(1)} km from ${query}.`;
      $("map-status").textContent=$("search-message").textContent;
    };
    $("download").onclick=() => {
      const url=URL.createObjectURL(new Blob([C.annualCsv(selected,D.years)],{type:"text/csv;charset=utf-8"}));
      const link=document.createElement("a"); link.href=url; link.download=`arces-${selected.id}-annual.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
    };
    const requested = new URLSearchParams(location.search);
    const requestedCell = D.cells.find(cell => cell.id === requested.get("cell"));
    select(requestedCell || C.nearest(D.cells,{lat:43.65,lon:-79.38}));
    const requestedLayer = requested.get("layer");
    if (Object.hasOwn(ranges,requestedLayer)) changeLayer(requestedLayer);
    else { updateLegend(); renderYear(false); }
    if (requestedCell) map.setView([requestedCell.lat,requestedCell.lon],7,{animate:false});
    new ResizeObserver(() => map.invalidateSize()).observe($("map"));
  } catch (error) { $("fatal").hidden=false; $("fatal").textContent="Explorer could not load: "+error.message; console.error(error); }
})();

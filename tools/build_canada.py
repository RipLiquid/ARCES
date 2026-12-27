"""Build the Canadian provincial research package from public NASA POWER and boundary archives."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen
import numpy as np
import numcodecs
import pyogrio.raw
from pyproj import Transformer
import shapely
from shapely.geometry import box, mapping, shape

POWER = "https://nasa-power.s3.amazonaws.com/merra2/temporal/power_merra2_annual_temporal_utc.zarr/"
VARS = ("T2M", "PRECTOTCORR", "RH2M", "WS10M")
YEARS = list(range(1995, 2025))
IDS = ["10","11","12","13","24","35","46","47","48","59","60","61","62"]
PROJECTION = "+proj=cea +lat_ts=30 +datum=WGS84 +units=m +no_defs"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def cached(root, key):
    path = root / "power" / key
    if not path.is_file():
        path.parent.mkdir(parents=True, exist_ok=True)
        with urlopen(POWER + key, timeout=60) as response:
            raw = response.read()
        temporary=path.with_name(path.name+".part")
        temporary.write_bytes(raw)
        temporary.replace(path)
    return path.read_bytes()


def climate(root):
    meta_raw = cached(root, ".zmetadata")
    meta = json.loads(meta_raw)["metadata"]
    hashes = {".zmetadata": digest(meta_raw)}

    def read(name, suffix):
        key = name + "/" + suffix
        spec = meta[name + "/.zarray"]
        raw = cached(root,key)
        hashes[key] = digest(raw)
        data = numcodecs.get_codec(spec["compressor"]).decode(raw)
        for f in reversed(spec.get("filters") or []):
            data = numcodecs.get_codec(f).decode(data)
        return np.frombuffer(data,dtype=spec["dtype"]).reshape(spec["chunks"])

    lat, lon, time = (read(k,"0") for k in ("lat","lon","time"))
    dates = [(date(1981,12,31)+timedelta(days=int(x))).year for x in time]
    assert dates[14:44] == YEARS
    assert np.allclose(np.diff(lat),.5) and np.allclose(np.diff(lon),.625)
    # Full native Canadian bounding rectangle including northern coastal waters.
    iy = np.where((lat>=40)&(lat<=90))[0]
    ix = np.where((lon>=-145)&(lon<=-50))[0]
    arrays = {v:np.full((30,len(iy),len(ix)),np.nan) for v in VARS}
    jobs = [(v,i,j) for v in VARS for i in sorted(set(iy//30)) for j in sorted(set(ix//30))]
    def tile(job):
        v,i,j=job
        x=read(v,f"0.{i}.{j}")[14:44]
        iids=np.where(iy//30==i)[0];jids=np.where(ix//30==j)[0]
        block=x[:,iy[iids]%30,:][:,:,ix[jids]%30]
        arrays[v][:,iids[:,None],jids]=block
    with ThreadPoolExecutor(max_workers=8) as workers:
        list(workers.map(tile,jobs))
    for name,array in arrays.items():
        attrs=meta[name+"/.zattrs"]
        array[(array<attrs["valid_min"])|(array>attrs["valid_max"])]=np.nan
    print("Downloaded annual POWER variables",len(jobs),"chunks",flush=True)
    return lat[iy],lon[ix],arrays,hashes,{v:meta[v+"/.zattrs"] for v in VARS}


def geometry(path, code=None):
    kw={"columns":["PRUID","PRENAME"],"where":f"PRUID = '{code}'"} if code else {"columns":[]}
    info,_,wkb,fields=pyogrio.raw.read("/vsizip/"+str(path.resolve()).replace("\\","/"),**kw)
    to_area=Transformer.from_crs(info["crs"],PROJECTION,always_xy=True)
    geom=shapely.transform(shapely.from_wkb(wkb),to_area.transform,interleaved=False)
    return shapely.make_valid(geom),fields


def cartographic_display(path, code):
    info,_,raw,_=pyogrio.raw.read("/vsizip/"+str(path.resolve()).replace("\\","/"),
                                 columns=["PRUID"], where=f"PRUID = '{code}'")
    geom=shapely.make_valid(shapely.simplify(shapely.from_wkb(raw)[0],10000,preserve_topology=False))
    to_geo=Transformer.from_crs(info["crs"],"EPSG:4326",always_xy=True)
    return mapping(shapely.transform(geom,to_geo.transform,interleaved=False))


def display_lambert(geometry):
    transform=Transformer.from_crs("EPSG:4326","EPSG:3347",always_xy=True)
    projected=shapely.transform(shape(geometry),transform.transform,interleaved=False)
    return mapping(shapely.transform(projected,lambda xy:xy/1000))


def area_weights(digital, carto, lakes, grid, x, y):
    """Tile the input geometries before intersection to bound topology work."""
    source = [digital,carto,lakes]
    pieces = [shapely.get_parts(g) for g in source]
    trees = [shapely.STRtree(p) for p in pieces]

    def clip(index,bounds):
        subset=pieces[index][trees[index].query(box(*bounds))]
        if len(subset)==0:
            return shapely.GeometryCollection()
        return shapely.union_all(shapely.make_valid(shapely.clip_by_rect(subset,*bounds)))

    full=np.zeros(grid.shape)
    land=np.zeros(grid.shape)
    for i in range(0,len(y),10):
        for j in range(0,len(x),10):
            section=np.s_[i:i+10,j:j+10]
            portion=grid[section]
            bounds=shapely.total_bounds(portion.ravel())
            d=clip(0,bounds)
            if d.is_empty:
                continue
            full[section]=shapely.area(shapely.intersection(portion,d))/1e6
            c=clip(1,bounds)
            if not c.is_empty:
                selected=shapely.difference(shapely.intersection(d,c),clip(2,bounds))
                land[section]=shapely.area(shapely.intersection(portion,selected))/1e6
    return full,np.minimum(full,land)


def build(root):
    lat,lon,values,hashes,attrs=climate(root)
    to_area=Transformer.from_crs("EPSG:4326",PROJECTION,always_xy=True)
    x=np.asarray(to_area.transform(lon,np.zeros_like(lon))[0])
    y=np.asarray(to_area.transform(np.zeros_like(lat),lat)[1])
    west=np.asarray(to_area.transform(lon-.3125,np.zeros_like(lon))[0])
    east=np.asarray(to_area.transform(lon+.3125,np.zeros_like(lon))[0])
    south=np.asarray(to_area.transform(np.zeros_like(lat),lat-.25)[1])
    north=np.asarray(to_area.transform(np.zeros_like(lat),np.minimum(lat+.25,90))[1])
    grid=shapely.box(west[None,:],south[:,None],east[None,:],north[:,None])
    # Natural Earth lakes are an additional mapped inland-water mask.
    info,_,raw,_=pyogrio.raw.read("/vsizip/"+str((root/"lakes.zip").resolve()).replace("\\","/"),bbox=(-145,40,-50,90),columns=[])
    lakes=shapely.union_all(shapely.make_valid(shapely.transform(shapely.from_wkb(raw),to_area.transform,interleaved=False)))
    to_geo=Transformer.from_crs(PROJECTION,"EPSG:4326",always_xy=True)
    regions=[]
    for code in IDS:
        digital,fields=geometry(root/"lpr_000a21a_e.zip",code)
        carto,_=geometry(root/"lpr_000b21a_e.zip",code)
        digital=digital[0]
        all_weights,land_weights=area_weights(digital,carto[0],lakes,grid,x,y)
        weights={"all":all_weights,"land":land_weights,"water":all_weights-land_weights}
        name=str(fields[1][0])
        region={"id":code,"name":name,"geometry":mapping(shapely.transform(shapely.simplify(digital,6000,preserve_topology=True),to_geo.transform,interleaved=False)),"masks":{}}
        for mask,w in weights.items():
            total=float(w.sum())
            assert total>0,(code,mask)
            output={"areaKm2":total,"cellCount":int(np.count_nonzero(w>0)),"variables":{}}
            for v,a in values.items():
                valid=np.isfinite(a)
                coverage=np.sum(valid*w,axis=(1,2))/total
                sums=np.sum(np.where(valid,a,0)*w,axis=(1,2))/total
                output["variables"][v]={"annual":[float(z) if zc>=1-1e-10 else None for z,zc in zip(sums,coverage)],"coverage":[float(min(1,max(0,z))) for z in coverage]}
            region["masks"][mask]=output
        relative=abs(all_weights.sum()-digital.area/1e6)/(digital.area/1e6)
        assert relative<.001,(code,relative)
        region["areaClosureRelativeError"]=float(relative)
        region["cartographicGeometry"]=cartographic_display(root/"lpr_000b21a_e.zip",code)
        region["displayLambert"]=display_lambert(region["cartographicGeometry"])
        region["administrativeLambert"]=display_lambert(region["geometry"])
        # Exact per-cell weights are retained for reproducibility.
        region["weights"]=[[int(i),int(j),float(all_weights[i,j]),float(land_weights[i,j])] for i,j in np.argwhere(all_weights>0)]
        regions.append(region)
        print(code,name,region["masks"]["all"]["cellCount"],"closure",relative,flush=True)
    return {"schema_version":1,"years":YEARS,"latitudes":lat.tolist(),"longitudes":lon.tolist(),"regions":regions,"variables":attrs,"source":{"power":POWER,"power_sha256":hashes,"boundary_sha256":{n:digest((root/n).read_bytes()) for n in ("lpr_000a21a_e.zip","lpr_000b21a_e.zip","lakes.zip")},"projection":PROJECTION}}


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input",type=Path)
    parser.add_argument("output",type=Path)
    args=parser.parse_args()
    data=build(args.input)
    text=json.dumps(data,separators=(",",":"),allow_nan=False,ensure_ascii=True).replace("<","\\u003c").replace(">","\\u003e").replace("&","\\u0026")
    args.output.write_text("window.ARCES_CANADA = "+text+";\n",encoding="utf-8",newline="\n")

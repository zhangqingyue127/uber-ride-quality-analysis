"""Assign tax-lot points to official TLC zones. Both layers use NY Long Island feet."""

from pathlib import Path
import csv, os, hashlib, json
import shapefile, shapely as sh, numpy as np, pandas as pd

os.chdir(Path(__file__).resolve().parent)
raw = Path(os.environ.get("TLC_RAW", "raw"))
if not raw.exists():
    raw = next(p for p in [Path("../data/raw"), Path("../../data/raw")] if p.exists())
out = Path("output")
out.mkdir(exist_ok=True)
lookup = pd.read_csv(raw / "taxi_zone_lookup.csv", keep_default_na=False).set_index(
    "LocationID"
)
r = shapefile.Reader(str(raw / "taxi_zones.zip"))
geom = {
    int(x.record["LocationID"]): sh.make_valid(
        sh.geometry.shape(x.shape.__geo_interface__)
    )
    for x in r.iterShapeRecords()
}
assert len(geom) == 263
lots = pd.read_csv(raw / "pluto.csv", low_memory=False)
assert len(lots) < 1500000 and lots.version.nunique() == 1
usable = lots.dropna(subset=["xcoord", "ycoord", "resarea", "comarea"]).copy()
usable = usable[usable.resarea + usable.comarea > 0].reset_index(drop=True)
points = sh.points(usable.xcoord, usable.ycoord)
ids = np.array(list(geom))
shapes = np.array(list(geom.values()))
sh.prepare(shapes)
zones, ix = sh.STRtree(points).query(shapes, predicate="contains")
usable["zid"] = pd.Series(ids[zones], index=ix).loc[
    lambda x: ~x.index.duplicated(keep=False)
]
stats = usable.groupby("zid").agg(
    lots=("resarea", "size"),
    res=("resarea", "sum"),
    com=("comarea", "sum"),
    office=("officearea", "sum"),
    retail=("retailarea", "sum"),
)
rows = []
for i, z in lookup.iterrows():
    a = stats.loc[i] if i in stats.index else pd.Series(0, index=stats.columns)
    floor = a.res + a["com"]
    home = a.res / floor if floor else 0
    business = (a.office + a.retail) / floor if floor else 0
    if i in [1, 264, 265]:
        kind = "市外或未知"
    elif i in [132, 138]:
        kind = "机场"
    elif a.lots < 30 or floor < 100000:
        kind = "证据不足"
    elif business >= 0.40:
        kind = "商业区"
    elif home >= 0.70:
        kind = "住宅区"
    else:
        kind = "混合及其他"
    rows.append(
        [
            i,
            z.Borough,
            z.Zone,
            kind,
            int(a.lots),
            int(floor),
            home if floor else None,
            business if floor else None,
        ]
    )
df = pd.DataFrame(
    rows,
    columns="zid borough zone kind lots floor_ft2 residential_share business_share".split(),
)
df.to_csv(out / "zones.csv", index=False)
print(df.groupby("kind").size(), df[df.kind == "商业区"].zone.tolist())
metadata = dict(
    version=lots.version.iloc[0],
    lots=len(lots),
    usable=len(usable),
    matched=int(usable.zid.notna().sum()),
    hashes={},
)
for file in (
    "taxi_zones.zip",
    "taxi_zone_lookup.csv",
    "pluto.csv",
    "fhvhv_tripdata_2025-01.parquet",
):
    with (raw / file).open("rb") as f:
        metadata["hashes"][file] = hashlib.file_digest(f, "sha256").hexdigest()
(out / "sources.json").write_text(json.dumps(metadata, indent=2))
paths = {}
for i, g in geom.items():
    if i == 1:
        continue
    rings = []
    for part in sh.get_parts(g.simplify(55, preserve_topology=True)):
        if part.geom_type != "Polygon":
            continue
        for line in [part.exterior, *part.interiors]:
            rings.append(
                "M"
                + " ".join(
                    f"{(x - 910000) / 160:.1f},{(275000 - y) / 160:.1f}"
                    for x, y in line.coords
                )
                + "Z"
            )
    paths[i] = "".join(rings)
(out / "paths.json").write_text(json.dumps(paths))
print(metadata)

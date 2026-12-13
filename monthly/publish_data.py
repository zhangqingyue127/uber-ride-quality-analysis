"""Build a static analytical snapshot from the exact FastAPI sources."""

from pathlib import Path
import json, gzip, shutil
import numpy as np
import server as api
from fastapi.encoders import jsonable_encoder

out = Path("../docs/data")
out.mkdir(exist_ok=True, parents=True)
(out.parent / ".nojekyll").touch()


def write(name, payload):
    (out / name).write_bytes(gzip.compress(payload, compresslevel=6, mtime=0))


def data(name, obj):
    write(
        name,
        json.dumps(
            jsonable_encoder(obj), ensure_ascii=False, separators=(",", ":")
        ).encode(),
    )


data("meta.bin", dict(**api.meta(), kinds=list(api.kinds.values())))
data("evidence.bin", api.evidence())
for s, source in enumerate(["validated", "sample"]):
    initial = api.summary(*api.condition(s=s, a=6 if s else 1, b=19 if s else 31))
    data(f"home{s}.bin", initial)
    # One block per pickup zone, date, hour and complete validation mask.
    # Delta-encoded ordered waits are lossless and contain no source row IDs.
    api.db.execute(f"""create temp table packed as select
      day(day_key)::int d,hr::int h,zid::int z,flags::int mask,
      coalesce(wait_s,0)::int AS seconds,
      epoch(pickup_datetime-request_datetime)::int raw_s
      from {source}""")
    assert (
        api.db.execute(
            "select count(*) from packed where mask&4>0 or raw_s is null or seconds not between 0 and 65535"
        ).fetchone()[0]
        == 0
    )
    groups = api.db.execute("""select d,h,z,mask,count(*)::int n,sum(raw_s)::int raw_total
    from packed group by all order by d,h,z,mask""").fetchnumpy()
    headers = np.column_stack(list(groups.values())).astype("<i4")
    waits = api.db.execute(
        "select seconds::usmallint w from packed where mask&2=0 order by d,h,z,mask,seconds"
    ).fetchnumpy()["w"]
    assert len(waits) == initial["total"]["valid"] and waits.max() < 10702
    delta = np.diff(waits, prepend=np.uint16(0)).astype("<u2")
    starts = np.cumsum(headers[headers[:, 3] & 2 == 0, 4])
    assert starts[-1] == len(waits)
    delta[starts[:-1]] = waits[starts[:-1]]
    write(f"index{s}.bin", headers.tobytes())
    write(f"waits{s}.bin", delta.tobytes())
    api.db.execute("drop table packed")
    # Column order is also the grid and CSV order.
    cur = api.db.execute(f"""select day(day_key) d,hr,{",".join(api.fields)}
    from {source} left join zones using(zid) where flags>0 order by ride_id""")
    byday = {}
    while batch := cur.fetchmany(5000):
        for d, h, *values in batch:
            byday.setdefault(d, []).append([h, *values])
    assert sum(map(len, byday.values())) == initial["total"]["flagged"]
    for day in range(6 if s else 1, 20 if s else 32):
        data(f"rows{s}-{day}.bin", byday.get(day, []))
    print(s, len(headers), len(waits), flush=True)
print(sum(x.stat().st_size for x in out.glob("*.bin")))

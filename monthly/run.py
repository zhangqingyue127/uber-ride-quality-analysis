from pathlib import Path
import os, sys, duckdb, time, json

os.chdir(Path(__file__).resolve().parent)
raw = Path(os.environ.get("TLC_RAW", "raw"))
if not raw.exists():
    raw = next(p for p in [Path("../data/raw"), Path("../../data/raw")] if p.exists())
source = raw / "fhvhv_tripdata_2025-01.parquet"
for folder in ("work", "output", "work/tmp"):
    Path(folder).mkdir(exist_ok=True)
db = duckdb.connect(
    config={
        "memory_limit": "1900MB",
        "threads": 3,
        "temp_directory": str(Path("work/tmp").resolve()),
        "preserve_insertion_order": False,
    }
)


def script(name, **kwargs):
    start = time.monotonic()
    db.execute(Path(name + ".sql").read_text(encoding="utf8"), kwargs or None)
    print(name, round(time.monotonic() - start, 2), flush=True)


if "--reuse" not in sys.argv:
    script("detail", source=str(source))
db.execute("CREATE VIEW rides AS FROM 'work/rides.parquet'")
n = db.execute(
    "select count(*),min(day_key),max(day_key),count(distinct zid) from rides"
).fetchone()
print(n, flush=True)
assert n[0] == 15356455 and str(n[1]) == "2025-01-01" and str(n[2]) == "2025-01-31"
if "--detail-only" in sys.argv:
    sys.exit()
script("monitor")
script("review")
import deliver

deliver.build(db)

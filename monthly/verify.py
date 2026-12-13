"""Regression checks against the pinned January release and the saved report."""

from zipfile import ZipFile
import json
from pathlib import Path
from server import summary, condition, rows, evidence, audit, meta


def check():
    full = summary(*condition())
    sample = summary(*condition(s=1, a=6, b=19))
    for d, expected in [
        (full, (15356455, 15235488, 189786, 334492, 482)),
        (sample, (284426, 283482, 11312, 13035, 683)),
    ]:
        t = d["total"]
        assert (t["n"], t["valid"], t["late"], t["flagged"], t["pct"][1]) == expected
        for part in [
            d["segments"],
            d["hours"],
            [x for x in d["geo"] if x["hr"] is None],
        ]:
            for key in ["n", "late", "valid", "flagged"]:
                assert sum(x[key] for x in part) == t[key]
        assert t["rate"] == t["late"] / t["valid"]
    assert len(meta()["paths"]) == 262
    assert len(full["queue"]) == 380
    x = full["queue"][0]
    assert (
        x["zid"],
        x["hr"],
        x["late"],
        x["valid"],
        x["base_late"],
        x["base_n"],
        x["next_late"],
    ) == (138, 21, 334, 848, 173, 1446, 74)
    assert rows(
        "select sum(late) l,sum(valid) n from 'output/hourly.csv' where zid=138 and hr=21 and day_key in ('2025-01-06','2025-01-13')"
    )[0] == dict(l=173, n=1446)
    assert round(sample["queue"][0]["delta"] * 100, 2) == 37.17
    assert (
        next(x for x in sample["geo"] if x["hr"] is None and x["zid"] == 132)["late"]
        == 10313
    )
    assert [x["trip"]["flags"] for x in evidence()] == [1, 2, 16]
    assert sum(x["n"] * x["flags"].bit_count() for x in audit(condition(s=1))) == 13095
    assert summary(*condition(z=103))["total"]["n"] == 0
    assert summary(*condition(k=1))["total"]["n"] == 565555
    assert summary(*condition(s=1, r=16))["total"]["n"] == 19
    assert rows(
        "select count(*) n,count(distinct ride_id) u from 'output/priority.csv'"
    )[0] == dict(n=3800, u=3800)
    pbix = Path("PowerBI/MonthlyOps.pbix")
    if pbix.exists():
        with ZipFile(pbix) as z:
            assert z.testzip() is None and z.getinfo("DataModel").file_size > 0
            pages = [
                json.loads(z.read(i))["displayName"]
                for i in z.namelist()
                if i.endswith("/page.json")
            ]
            assert set(pages) == {"业务监控", "Case 复盘"}
            assert len([i for i in z.namelist() if i.endswith("/visual.json")]) == 21
            print("PBIX OK")
    print("Monthly, sample, cases, zones and alert checks passed")


if __name__ == "__main__":
    check()

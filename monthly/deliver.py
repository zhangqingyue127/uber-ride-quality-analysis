import json
from pathlib import Path


def build(db):
    totals = db.execute(
        "select sum(n),sum(valid),sum(late),sum(flagged),count(*),countif(alert) from monitor"
    ).fetchone()
    assert totals[0] == 15356455 and totals[1] == 15235488
    assert db.execute(
        "select count(*),count(wait_s),countif(flags>0),countif(delayed) from 'work/sample.parquet'"
    ).fetchone() == (284426, 283482, 13035, 11312)
    assert (
        db.execute("select count(*) from 'output/hourly.csv'").fetchone()[0]
        == totals[4]
    )
    assert (
        db.execute(
            "select count(*) from alerts where weeks<2 or valid<75 or base_n<150"
        ).fetchone()[0]
        == 0
    )
    print(totals)
    print(
        db.execute(
            "select slot,zone,valid,late,rate,baseline,excess,next_rate from alerts order by excess desc limit 6"
        ).fetchall()
    )

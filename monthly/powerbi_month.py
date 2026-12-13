"""Run inside monthly/. Reuse the legacy report's PBIR component functions."""

from pathlib import Path
import csv, json, uuid, hashlib
from pbi_components import *

h = table(
    "Hourly",
    "output/hourly.csv",
    "slot:区域时段:s day_key:上车日:s hr:小时:i zone:上车区:s kind:分区:s n:总行程:i valid:有效:i late:超时:i flagged:待核查:i seconds:总秒数:n alert:告警:s",
)
p = table(
    "Priority",
    "output/priority.csv",
    "slot:告警时段:s zone:上车区:s priority:优先级:s ride_id:源行号:i request_datetime:请求时间:s pickup_datetime:上车时间:s wait_s:等待秒数:i approach_s:接驾秒数:i boarding_s:上车秒数:i flags:规则掩码:i",
)
a = table(
    "Alerts",
    "output/alerts.csv",
    "slot:告警时段:s priority:优先级:s zone:区域:s hr:小时:i day_key:上车日:s valid:有效行程:i late:超时量:i baseline:历史超时率:n rate:超时率:n excess:估算超额:n next_rate:下周同期:n",
)
for col in a["columns"]:
    if col["name"] in ["baseline", "rate", "next_rate"]:
        col["formatString"] = "0.00%"
for name, title, formula, fmt in [
    ("Valid trips", "有效行程", "SUM(Hourly[valid])", "#,0"),
    ("Late trips", "超时行程", "SUM(Hourly[late])", "#,0"),
    ("Flagged trips", "待核查", "SUM(Hourly[flagged])", "#,0"),
    (
        "Mean wait",
        "平均等待分钟",
        "DIVIDE(SUM(Hourly[seconds]),60*[Valid trips])",
        "0.00",
    ),
    ("Timeout rate", "超时率", "DIVIDE([Late trips],[Valid trips])", "0.00%"),
]:
    h["measures"].append(dict(name=name, expression=formula, formatString=fmt))
    names["Hourly", name] = title
save(
    model / "model.bim",
    dict(
        compatibilityLevel=1567,
        model=dict(
            culture="en-US",
            defaultPowerBIDataSourceVersion="powerBI_V3",
            sourceQueryCulture="en-US",
            tables=tables,
            relationships=[
                dict(
                    name=str(uuid.uuid5(uuid.NAMESPACE_URL, "urn:ride:monthly")),
                    fromTable="Priority",
                    fromColumn="slot",
                    toTable="Alerts",
                    toColumn="slot",
                    crossFilteringBehavior="oneDirection",
                )
            ],
            annotations=[
                dict(name="PBI_QueryOrder", value='["Hourly","Alerts","Priority"]')
            ],
        ),
    ),
)
page(0, "业务监控")
heading(
    "01    纽约 Uber    /    全月服务质量",
    "2025 年 1 月    ·    纽约当地上车时间    ·    等待超过 15 分钟 / 有效行程    ·    区域类型按 PLUTO 建筑面积推断",
)
for i, (title, col) in enumerate(
    zip(["上车区域", "日期", "小时", "区域类型"], ["zone", "day_key", "hr", "kind"])
):
    slicer(title, "Hourly." + col, 16 + i * 355, 101, 343)
for j, name in enumerate(
    ["Valid trips", "Mean wait", "Late trips", "Timeout rate", "Flagged trips"]
):
    card(names["Hourly", name], "Hourly." + name, 16 + j * 284, 202, 272)
chart(
    "clusteredColumnChart",
    "分区类型超时率",
    16,
    318,
    697,
    256,
    "Hourly.kind",
    "Hourly.Timeout rate",
    ("Hourly.Timeout rate", "Descending"),
)
chart(
    "lineChart",
    "每小时等待超时率",
    725,
    318,
    699,
    256,
    "Hourly.hr",
    "Hourly.Timeout rate",
    ("Hourly.hr", "Ascending"),
    "#CF672D",
)
grid(
    "超时贡献排名",
    16,
    586,
    827,
    257,
    [
        "Hourly." + s
        for s in ["zone", "Valid trips", "Mean wait", "Late trips", "Timeout rate"]
    ],
    ("Hourly.Late trips", "Descending"),
)
chart(
    "lineChart",
    "每日平均等待时间   /   分钟",
    855,
    586,
    569,
    257,
    "Hourly.day_key",
    "Hourly.Mean wait",
    ("Hourly.day_key", "Ascending"),
)
page(1, "Case 复盘")
heading(
    "02    异动调查    /    Case 复盘",
    "过去 3 周同区同星期同小时    ·    下周数据仅供观察    ·    选择告警查看该时段等待最久的 10 条超时行程",
)
for i, col in enumerate(["priority", "zone", "day_key", "hr"]):
    slicer(names["Alerts", col], "Alerts." + col, 16 + i * 355, 101, 343)
grid(
    "调查队列   /   按估算超额行程降序",
    16,
    204,
    1408,
    280,
    [
        "Alerts." + s
        for s in [
            "slot",
            "priority",
            "zone",
            "valid",
            "late",
            "baseline",
            "rate",
            "excess",
            "next_rate",
        ]
    ],
    ("Alerts.excess", "Descending"),
)
grid(
    "重点行程抽查   /   验证司机到达前后分段，再核查派单和通行数据",
    16,
    496,
    1408,
    345,
    [
        "Priority." + s
        for s in [
            "slot",
            "zone",
            "ride_id",
            "request_datetime",
            "pickup_datetime",
            "wait_s",
            "approach_s",
            "boarding_s",
            "flags",
        ]
    ],
    ("Priority.wait_s", "Descending"),
)
print("Created", len(list(base.rglob("visual.json"))), "visuals")

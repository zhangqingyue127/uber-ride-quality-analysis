# 纽约 Uber 出行服务质量分析与异常复盘

**[打开交互式面板](https://zhangqingyue127.github.io/uber-ride-quality-analysis/)**　·　[演示讲解](monthly/DEMO.md)　·　[Power BI 报表](monthly/PowerBI/MonthlyOps.pbix)　·　[运行与复现](monthly/README.md)　·　[English](README.en.md)

2025 年 1 月，纽约 Uber 完单行程的等待超时率为 **1.25%**。为什么需要优先调查 LaGuardia 机场 1 月 20 日晚 9 点的接驾情况？打开面板，点击异常调查队列第一条，即可从全月指标追踪到具体行程。

面板默认中文，右上角可切换 English 并记住选择。无需登录或安装软件。公开版覆盖完整指标，明细与 CSV 仅包含命中规则的记录。复盘状态和备注保存在当前浏览器。

| 原始行程 | 有效等待 | 平均等待 | P90 等待 | 等待超过 15 分钟 | 去重待核查行程 |
|---:|---:|---:|---:|---:|---:|
| 15,356,455 | 15,235,488 | 4.56 分钟 | 8.03 分钟 | 189,786 | 334,492 |

[![运营总览与异常调查队列](monthly/screenshots/overview.png)](https://zhangqingyue127.github.io/uber-ride-quality-analysis/)

## 两条演示路线

### 1. [机场等待超时调查](https://zhangqingyue127.github.io/uber-ride-quality-analysis/?demo=airport&lang=zh)

JFK 全月有 21,993 条超时，占全月超时量的 11.59%，贡献量最高。若按单小时超出历史基线的行程量排序，首要调查对象是 LaGuardia 机场。

| 同一区域、周一 21 时 | 有效行程 | 超时量 | 超时率 |
|---|---:|---:|---:|
| 1 月 6 日与 13 日合并基线 | 1,446 | 173 | 11.96% |
| 1 月 20 日异常时段 | 848 | 334 | 39.39% |
| 1 月 27 日跟踪观察 | 750 | 74 | 9.87% |

异常时段较基线上升 **27.42 个百分点**，估计多出 233 条超时行程。对比 1 月 13 日，司机到达前耗时中位数增加约 4.03 分钟，到达后至上车增加约 0.12 分钟。建议优先核查可用司机、派单耗时和航站楼通行情况。次周回落 29.52 个百分点，公开数据没有干预记录，无法确定回落原因。

### 2. [时间倒序 Case 复盘](https://zhangqingyue127.github.io/uber-ride-quality-analysis/?demo=clock&lang=zh)

三区样本中，有 944 条记录的上车时间早于请求时间。保留源行号，将无效等待设为空值，避免负时长拉低平均值。进入指标的负等待由 944 条降至 **0 条**，平均等待由 5.97 分钟校正为 6.02 分钟。异常组中 96.19% 的请求落在整五分钟刻度，下一步需核实预约时间的含义和时间取整逻辑。

| 区域调查 | 时间倒序复盘 | 数据质量与查询性能 |
|---|---|---|
| [![区域调查](monthly/screenshots/region.png)](monthly/screenshots/region.png) | [![时间倒序复盘](monthly/screenshots/clock.png)](monthly/screenshots/clock.png) | [![整月审计](monthly/screenshots/monthly-audit.png)](monthly/screenshots/monthly-audit.png) |

## 数据处理与验证

- **数据处理**　Python、DuckDB SQL 处理 Parquet 明细，以 Pandas 和空间匹配补充区域属性。地图覆盖纽约市 262 个出租车区，其中 259 个当月有上车记录。市外记录仍计入总体指标。
- **指标口径**　时间有效需满足请求、上车、下车时间完整且有序。超时率按等待超过 900 秒的行程数除以有效行程数计算。P90 直接按等待时间分布计算。待核查行程包含真实长等待和数据疑点，按源行号去重。
- **告警筛选**　按同区域、星期和小时回看 3 周，至少 2 周各有 30 条有效记录，合并基线至少 150 条，当期至少 75 条。超时率上升至少 5 个百分点且超额量至少 10 条，筛出 380 个候选时段。项目单独复盘了 3 个典型案例。
- **查询优化**　将全月明细预聚合为 185,743 行区域小时记录。相同的区域超时排名查询耗时中位数从 321.41 毫秒降至 37.63 毫秒，减少 **88.29%**。本机 DuckDB 4 线程，预热 1 次，交替执行 10 次，结果逐行一致。不含建表、网络或渲染时间。[测试代码](monthly/benchmark_month.py) · [原始计时](monthly/output/benchmark_month.csv)
- **展示与复现**　FastAPI 提供本地查询，React、TypeScript 与 ECharts 实现交互面板。GitHub Pages 读取压缩快照，在浏览器内筛选和重算。Power BI 加载区域小时汇总、380 条告警和 3,800 条重点行程。[演示核验 SQL](monthly/demo_checks.sql) · [浏览器测试](monthly/web/test.mjs)

## 数据来源与适用范围

[NYC TLC 公开行程](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page) · [字段字典](https://www.nyc.gov/assets/tlc/downloads/pdf/data_dictionary_trip_records_hvfhs.pdf) · [区域编码](https://d37ci6vzurychx.cloudfront.net/misc/taxi_zone_lookup.csv) · [地块用途 PLUTO](https://data.cityofnewyork.us/City-Government/Primary-Land-Use-Tax-Lot-Output-PLUTO-/64uk-42ks/about_data)

本项目独立分析 HV0003 历史完单数据，不代表 Uber 官方运营结论。缺少完整派单、取消、投诉和司机供给数据。住宅区与商业区依据后续版本 PLUTO 建筑面积推断，无法识别实际行程目的。

全月版按上车时间统计。保留的原版按 1 月 6–19 日请求时间筛选 JFK、Midtown Center 和 Williamsburg North，共 284,426 条。JFK 占该样本超时量的 91.17%，该比例只适用于这三个区域。

[原版 Excel 复盘](reports/case_review.xlsx) · [原版业务报告](reports/business_insights.md) · [原版 Power BI](dashboard/ride_quality.pbix) · [原版离线网页](dashboard/index.html) · [原版复现及性能实验](README.en.md#reproduce)



# Power BI 服务质量分析

直接打开 [ride_quality.pbix](ride_quality.pbix)。文件内含数据模型，可离线查看。刷新读取本项目 dashboard/Rides.csv 和 reports/incidents.csv，移动目录后可在“转换数据”中更改数据源路径。无需发布到云端。

- 业务监控页可按区域、日期、日期类型和拼车请求筛选。时间按纽约当地的请求时间计算，等待超过 900 秒才计为超时。
- Case 复盘页可按区域、异常类别、规则、日期筛选。上方卡片按行程和规则分别计数。下方三个案例是固定复盘，不随筛选变化。选择 negative_fare 应显示 19 条行程。
- 页面较小时可折叠右侧筛选、可视化和数据面板。业务报告中的四周对照与两周主报表分开计算。

## 源项目与复现

在项目根目录执行 python src/powerbi.py 会按当前目录重建 PowerBI/RideQuality.pbip 及报表和模型定义。此操作会覆盖生成的项目定义，保留手工修改前请另存副本。先用 Desktop 打开项目并刷新，再用“文件 > 另存为 > 浏览此设备”，选择 Power BI 文件（.pbix）。执行 python -X utf8 src/check_powerbi.py dashboard/ride_quality.pbix 可复核源数据、页面布局和保存后的文件结构。

## 从 CSV 手动重建的参考步骤


导入本目录 Rides.csv 和上一级 reports/incidents.csv，分别命名为 Rides 和 Incidents。文件编码 UTF-8，逗号分隔，小数点使用英语（美国）区域设置。两个表的 file_row_number 均为整数，日期 service_date 设为日期，request_hour 设为整数，wait_s 和 wait_min 为小数，空值保留。按 file_row_number 从 Rides 一对多、单方向过滤 Incidents。检查自动创建的关系，避免重复连接。

逐条新建 measures.dax 中的度量，Delay rate 显示百分比，等待时间显示两位小数。区域或日期切片器均使用 Rides 中的字段。

1. 运营页用四张卡片展示 Valid trips、Mean wait min、P90 wait min、Delay rate。组合图按 request_hour 升序展示有效量和平均等待，矩阵按 pickup_zone 和 request_hour 用超时率着色，区域表按 Delayed trips 降序。
2. 复盘页按 Incidents 的 category、rule 筛选，展示 Flagged trips、Rule hits、行号、请求与上下车时间、距离和车费。规则切片器不反向筛选全体行程。用 file_row_number 关联 Excel 案例。行号设置为不汇总。

全选时应得到 283,482 条有效行程、11,312 条超时、3.99% 超时率、11.38 分钟 P90、13,035 条唯一命中行程。JFK Airport 在 2025-01-13 的 0 时应有 211 / 493 条超时。hourly.csv 可独立用作轻量导入，超时率取超时量之和除以有效量之和，跨小时 P90 必须回到明细重算。


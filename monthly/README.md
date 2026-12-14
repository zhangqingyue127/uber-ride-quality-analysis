# Ride Operations｜运行与复现

[在线面板](https://zhangqingyue127.github.io/uber-ride-quality-analysis/) · [中文演示流程](DEMO.md) · [项目说明](../README.md) · [English](README.en.md)

## 快速使用

默认中文，右上角可切换语言。可通过 [中文入口](https://zhangqingyue127.github.io/uber-ride-quality-analysis/?lang=zh) 或 [英文入口](https://zhangqingyue127.github.io/uber-ride-quality-analysis/?lang=en) 临时指定语言。区域名称沿用 TLC 原始命名。浏览器仅在本地保存复盘备注和语言偏好。

已准备好环境的 Windows 电脑可双击 `Start Ride Operations.cmd`。本地服务地址为 http://127.0.0.1:8766/ 。本地版支持查询全部行程，网页版仅开放待核查明细。

## 全新安装

建议 Python 3.14、Node 24、curl。以下命令在仓库根目录的 PowerShell 运行。已有一月原始文件时，可设置 TLC_RAW 指向其目录，跳过下载。区域地图和分类已随项目提供。

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r monthly/requirements.txt
python src/download.py
cd monthly
python run.py
python verify.py
cd web
npm ci
npm run build
cd ..
python launch.py
```

刷新数据前请停止 API，重新启动后查询缓存随之重建。全量 CSV 较大，建议缩小范围后导出。

## 数据与代码

| 模块 | 用途 |
|---|---|
| [detail.sql](detail.sql) | 保留源行号、提取 HV0003 行程、校验时间、拆分司机到达前后等待 |
| [monitor.sql](monitor.sql) | 规则掩码、区域小时聚合、滚动基线与异常筛选 |
| [review.sql](review.sql) | 告警排序、关联次周观察值、导出重点明细 |
| [server.py](server.py) | 通过 FastAPI 和 DuckDB 提供明细、连续分位数及聚合查询 |
| [zones.py](zones.py) | 地块点与 TLC 区域匹配、生成地图和用途分类 |
| [demo_checks.sql](demo_checks.sql) | 核对两条演示的原始证据 |
| [benchmark_month.py](benchmark_month.py) | 重跑区域排名耗时对照，更新本机计时文件 |

规则权重依次为 1 等待超时、2 时间倒序、4 时间缺失、8 里程非正、16 基础车费为负、32 行驶至少 1 英里且每英里基础车费超过 30 美元、64 时间有效且时速超过 80 英里、128 行程时长非正、256 里程或时长或费用缺失、512 区域编码缺失或越界。组合命中按位相加。只有关键时间缺失或倒序会使等待时长无效。

机场采用区域 132、138。其他市内区域至少需要 30 个匹配地块及 10 万平方英尺建筑面积。办公与零售占住宅和商业总面积至少 40% 归入商业区，住宅占比至少 70% 归入住宅区，其余归为混合或证据不足。原始输入哈希见 [sources.json](output/sources.json)。

## 网页和报表

在 monthly 中运行 `python publish_data.py` 生成压缩快照。进入 web 后执行 `npm run pages` 和 `node check-snapshot.mjs`。GitHub Pages 从 main 的 docs 目录部署。已启动服务时运行 `npm test` 测试本地版，设置 SITE_URL 后可测试网页版并更新截图。使用支持 DecompressionStream 的新版本浏览器。

快照使用日、小时、区域和规则组合分组，并对排序后的等待秒数做无损差分编码。当前版本锁定 2025 年 1 月数据，要求无缺失时间且等待秒数小于 10,702。更换数据集时需要同步调整编码和验证脚本。筛选异常规则会改变指标分母，选择超时规则后超时率为 100% 属于预期。

[Power BI 文件](PowerBI/MonthlyOps.pbix) 可直接打开。更换数据目录后在 monthly 内运行 `python powerbi_month.py`，在 Desktop 打开 PowerBI/MonthlyOps.pbip，刷新后另存为 PBIX。第二页按时段关联等待最长的 10 条超时记录。本地备注不与 [跟进模板](output/followup_template.csv) 自动同步。

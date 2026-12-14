# NYC Uber service quality and incident review

[中文版](README.md) · [LaGuardia investigation](https://zhangqingyue127.github.io/uber-ride-quality-analysis/?demo=airport&lang=en) · [Timestamp review](https://zhangqingyue127.github.io/uber-ride-quality-analysis/?demo=clock&lang=en)

**[Launch the interactive dashboard ↗](https://zhangqingyue127.github.io/uber-ride-quality-analysis/?lang=en)** · No installation or sign-in · January 2025 historical data

## Ride Operations · January 2025 citywide edition

| Trips | Valid waits | Mean wait | P90 | Waits >15 min | Timeout rate | Unique flagged trips |
|---:|---:|---:|---:|---:|---:|---:|
| 15,356,455 | 15,235,488 | 4.56 min | 8.03 min | 189,786 | 1.25% | 334,492 |

**Try this investigation.** Select the first LaGuardia event in the queue, compare its daily trend with earlier Mondays, then open **Review event**. The three original case studies are pinned in **Case review**. Select **3-zone sample** to reproduce the earlier JFK analysis.

**Browser edition.** The KPIs include all matching trips. Detail tables and CSV exports cover all flagged records only. Notes and status stay in your browser. Run the local edition for unrestricted detail queries.

**Stack.** Python, DuckDB SQL and Pandas for data preparation, FastAPI for local queries, React, TypeScript and Apache ECharts for the console. GitHub Pages serves a compressed historical snapshot with in-browser filtering.

[Run the Python console](monthly/README.en.md) · [Power BI monthly report](monthly/PowerBI/MonthlyOps.pbix) · [Case review](monthly/screenshots/case.png) · [Audit](monthly/screenshots/audit.png)

Across 15,356,455 recorded Uber trips, JFK contributed 21,993 of 189,786 timeouts (11.59%). The largest hourly excess occurred at LaGuardia on January 20 at 21:00. Of 848 valid waits, 334 exceeded 15 minutes, compared with 173 out of 1,446 in prior comparable hours. Follow the first queue item to inspect the evidence.

![Operations overview](monthly/screenshots/overview.png)

| Regional investigation | Case review | Data quality |
|---|---|---|
| [![Investigate a spike](monthly/screenshots/region.png)](monthly/screenshots/region.png) | [![Review a case](monthly/screenshots/case.png)](monthly/screenshots/case.png) | [![Audit rule hits](monthly/screenshots/audit.png)](monthly/screenshots/audit.png) |

The queue ranks 380 candidate zone-hours by estimated excess timeouts. It records signals for follow-up. Changes in later weeks do not establish the effect of an intervention. Area types use a later PLUTO land-use proxy. [Definitions, source links and limitations](monthly/README.en.md#pipeline-and-definitions).

## Original three-zone study · January 6–19 by request time

[Power BI report](dashboard/ride_quality.pbix) · [Offline HTML dashboard](dashboard/index.html) · [Read the case study in Chinese](reports/business_insights.md) · [Review the Excel workbook](reports/case_review.xlsx)

Download the PBIX to view the embedded data in Power BI Desktop. For the browser version, download the repository and open dashboard/index.html locally. To refresh the Power BI sources on another computer, update the CSV paths or run python src/powerbi.py from the project root to rebuild the PBIP with local paths.

| Sample trips | Valid waits | Mean | P90 | Waits over 15 min | Delay rate |
|---:|---:|---:|---:|---:|---:|
| 284,426 | 283,482 | 6.02 min | 11.38 min | 11,312 | 3.99% |

The first operational check should focus on overnight pickups at JFK. The airport contributed 10,313 of 11,312 waits over 15 minutes in this three-zone sample. On Monday, January 13 at midnight, 211 of 493 rides exceeded the threshold. The previous Monday had 38 of 675. Median time before driver arrival rose from 6.70 to 13.03 minutes among rides with ordered arrival timestamps. Dispatch and traffic logs would help distinguish potential causes.

## Data and scope

[NYC TLC trip records](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page) · [January 2025 HVFHV Parquet](https://d37ci6vzurychx.cloudfront.net/trip-data/fhvhv_tripdata_2025-01.parquet) · [Zone lookup](https://d37ci6vzurychx.cloudfront.net/misc/taxi_zone_lookup.csv) · [Field dictionary](https://www.nyc.gov/assets/tlc/downloads/pdf/data_dictionary_trip_records_hvfhs.pdf)

The release is pinned by multipart ETag and lookup checksum in src/download.py. Each source row represents a recorded trip. Filter HV0003 (Uber) by local request time from January 6 inclusive to January 20 exclusive. Pickup time is used only to assign a missing request to the audit cohort. No requests were missing in the extract. Pickup IDs 132, 161 and 255 cover an airport, a Manhattan business district and a Brooklyn neighborhood. These were selected for geographic contrast and volume before inspecting delays. All 1,008 zone-date-hour cells are represented. The results cannot estimate citywide service, unfulfilled demand, cancellations, complaints or available driver supply.

## Reproduce

Run from the repository root with Python 3.14, a recent curl on PATH and about 1 GB free. The download uses six parallel range requests. A verified local copy avoids the network.

```sh
python -m pip install -r requirements.txt
python src/download.py
python run.py
python src/verify.py
node src/test_dashboard.mjs
```

The pipeline uses Pandas for full-row duplicate detection and an independent time audit. DuckDB handles extraction, joins, flags, grouping sets, week comparisons, case evidence and the benchmark. It rebuilds the CSVs, processed Parquet, dashboard and workbook inputs. The final two commands check the delivered workbook and dashboard logic. Node 24 was used for the JS tests. Keep the original release for the fixed case IDs and regression tests. The written review and Excel snapshot refer to that release.

To rebuild the optional Excel snapshot, run node src/workbook.mjs with @oai/artifact-tool available to Node, then run src/pivot.ps1 in PowerShell with desktop Excel on Windows. The script adds a native date-filtered PivotTable and verifies its totals. The core Python workflow is independent of these tools. For Power BI use [the import guide](dashboard/PowerBI.md) and [measures](dashboard/measures.dax). Open the [native Power BI report](dashboard/ride_quality.pbix) for the two-week dashboard. The embedded model was refreshed in Desktop. Run python src/sensitivity.py for the separate four-week robustness check and python -X utf8 src/check_powerbi.py dashboard/ride_quality.pbix for file and source reconciliation.

## Definitions and checks

- Wait equals elapsed seconds from request to pickup divided by 60. All three core timestamps must be present and ordered. Preserve zero waits and the long tail. A delay is strictly over 900 seconds. The denominator is valid waits. P90 uses continuous linear interpolation over individual rides.
- 284,426 source rows yielded 283,482 valid waits and 944 quarantined rows. Mean wait was 6.02 minutes, P90 was 11.38 and 3.99% exceeded 15 minutes. The ratio in quality_report.csv uses all extracted rows for each check. Rule counts overlap. Duplicate candidates include every matching row and remain in the dataset. Zero-based file_row_number is a release-specific locator.
- Unmatched zone keys remain Unknown. Speed uses positive miles and reported trip seconds with valid timestamps. Review speed above 80 mph, negative base fare and base fare above $30 per mile for trips of at least one mile. Missing measurements and nonpositive distance or duration are flagged separately. These rules are project assumptions. A flag alone does not establish a defect.
- Risk ranks require 100 valid rides. Spike detection compares the same zone and request hour exactly seven days apart, requiring 100 valid rides on both dates. Weekends are Saturday and Sunday. One retrospective comparison is exploratory.
- reports/kpis.csv contains distinct grains. Filter grain before aggregation. Codes are 0 for date-zone-hour-day type, 7 for date, 9 for zone-hour, 11 for zone, 12 for hour-day type, 13 for hour, 14 for day type and 15 for overall. Use dashboard/Rides.csv for exact filtered percentiles. Sum late and valid before division. Never average group percentiles.
- reports/incidents.csv has one row per rule hit. reports/weekly.csv stores differences as fractions and minutes. reports/spikes.csv ranks changes in fractions. SQL in sql/cases.sql reproduces the case evidence.

## Measured query benchmark

DuckDB 2.0.1 on Windows with four threads. Each query computes valid count, delayed count and total wait seconds. Each layout gets one warmup and five timed executions in rotating order, including result fetching. All results must match exactly. Timings exclude ETL, file creation and preaggregation. See [raw timings](reports/benchmark.csv) and [queries](sql/benchmark.sql).

| Layout | Full period by zone, median ms | Jan 15 by hour, median ms |
|---|---:|---:|
| Five-column CSV | 255.68 | 232.26 |
| Single Parquet | 14.06 | 9.55 |
| Daily Parquet | 24.91 | 12.07 |
| Hourly aggregate | 8.16 | 7.48 |

The single Parquet file beat daily partitions for both queries at this scale. The hourly aggregate was fastest for these additive metrics, with a loss of trip-level detail. This is a local warm-run comparison. File sizes refer to benchmark projections and timings vary across runs.

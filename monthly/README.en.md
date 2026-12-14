# Ride Operations | NYC · January 2025

[Overview](screenshots/overview.png) · [Regional investigation](screenshots/region.png) · [Case review](screenshots/case.png) · [Data quality](screenshots/audit.png) · [Power BI](PowerBI/MonthlyOps.pbix) · [中文简历与口径](analysis_zh.md)

Independent historical analysis of completed Uber trips in the NYC TLC public file. No live connection to Uber. Dispatch attempts, rejected requests, cancellations and customer reports are unavailable.

## A two-minute investigation

1. Start at **Overview**. 189,786 out of 15,235,488 valid waits exceeded 900 seconds (1.25%). JFK has the largest monthly contribution (11.59%). Switch the map between counts and rates. Low-volume zones can have high rates.
2. Open the first queue item. At LaGuardia on Jan 20 at 21:00, 334 of 848 valid waits timed out (39.39%). Earlier Mondays at 21:00 had 173 / 1,446 (11.96%). At that rate about 101 timeouts were expected, so the estimated excess is 233. Drill into the daily plot or the highlighted count and export all matching rows.
3. **Review event** separates evidence from hypotheses. Of 847 paired arrivals, median request-to-arrival took 12.48 minutes and arrival-to-pickup 0.62 minutes. Compare supply and assignment logs with terminal access times before assigning a cause. Jan 27 had 74 / 750 (9.87%). There is no documented intervention. A causal claim would require an intervention log, comparable controls and repeated post-period checks.
4. In **Case review**, the first three entries reproduce the original project. Open C01 for JFK, C02 for timestamp order, C03 for negative fare. Local status and notes use browser storage per origin. The 380 machine-selected windows are leads, not reviewed incidents. [Follow-up template](output/followup_template.csv) is a separate starting worksheet for an owner, evidence, intervention date and outcome. It does not sync with browser notes.
5. Switch to **3-zone sample** and **Data quality**. Inspect rule overlaps and click negative base fare to see 19 rows. The original benchmark is for that sample only.

## GitHub Pages

[Open the interactive console](https://zhangqingyue127.github.io/uber-ride-quality-analysis/?lang=en). The same UI reads a static snapshot on Pages. Initial KPIs and alert rankings come from DuckDB. For filtering, the browser decodes sorted wait-second differences grouped by zone, day, hour and validation mask. It reconstructs exact histograms and interpolates quantiles. All flagged rows are available by day for drill-through. Unflagged detail stays local. No backend or login is required. Use a current browser with DecompressionStream support.

After rebuilding the local data, run `python publish_data.py` in monthly, then `npm run pages` and `node check-snapshot.mjs` in web using Node 24. Serve docs via HTTP for preview. Set SITE_URL to the preview URL and run `npm test` to regenerate screenshots. Deploy the docs directory on main. The release-specific encoder assumes no missing timestamps and waits under 10,702 seconds.

## Running locally

On the prepared Windows machine double-click **Start Ride Operations.cmd**. It reuses a running instance at http://127.0.0.1:8766/ or starts Python. Keep the console open when started this way. No cloud credentials are needed.

For a fresh checkout use Python 3.14, Node 24 and curl. Start in the repository root. The download checks the pinned January release. A pre-existing file may instead be placed under data/raw or an absolute TLC_RAW directory. The map and zone classifications are bundled.

~~~powershell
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
~~~

For headless service run `python -m uvicorn server:app --host 127.0.0.1 --port 8766`. In web run `npm test` with the service running and Edge or Chrome installed (or set BROWSER_PATH). Tests write the four screenshots. Stop the API before rebuilding data and restart to clear the in-memory query cache. Unfiltered CSV can be very large. Exports include the entire filtered set in scan order. Table sorting affects the interactive page only.

## Pipeline and definitions

- [TLC monthly file](https://d37ci6vzurychx.cloudfront.net/trip-data/fhvhv_tripdata_2025-01.parquet) · [HVFHS dictionary](https://www.nyc.gov/assets/tlc/downloads/pdf/data_dictionary_trip_records_hvfhs.pdf) · [TLC zones](https://d37ci6vzurychx.cloudfront.net/misc/taxi_zones.zip) · [Zone lookup](https://d37ci6vzurychx.cloudfront.net/misc/taxi_zone_lookup.csv) · [PLUTO](https://data.cityofnewyork.us/City-Government/Primary-Land-Use-Tax-Lot-Output-PLUTO-/64uk-42ks/about_data). See [input hashes](output/sources.json).
- [detail.sql](detail.sql) preserves all 15,356,455 HV0003 rows in the January pickup file. Local timestamps, zero-based physical source row IDs. 851 requests precede Jan 1. Original study uses Jan 6–19 **requests** at IDs 132, 161, 255 in this file.
- [monitor.sql](monitor.sql) validates ordered request, pickup and dropoff timestamps. Only missing or reversed core timestamps exclude waits. On-scene time is optional and must be between request and pickup for paired metrics. Other flags stay visible. 336,133 rule hits affect 334,492 distinct rows. 1,640 rows hit multiple rules. Bit weights in order are 1 timeout, 2 reversed, 4 missing time, 8 distance ≤0, 16 negative base fare, 32 base fare above $30/mile for ≥1 mile, 64 speed above 80 mph with valid wait, 128 duration ≤0, 256 missing motion or fare, 512 missing or out-of-range zone. A flag is a review signal.
- [server.py](server.py) uses DuckDB over local Parquet. Percentiles are continuous quantiles of individual waits, in seconds before display conversion. Rates are ratios of summed counts. Exception filters redefine the cohort, so a timeout-only cohort necessarily has 100% timeout rate. With a rule selected, the queue lists up to 50 highest hit counts with prior-week counts. The hourly comparison shifts the selected range back seven days, clipped to available dates. The daily view shows the full date context. Missing baseline points are unknown.
- [review.sql](review.sql) adds next-week observations after scoring. Compare the same zone, weekday and hour 7, 14 and 21 days earlier within January. At least two weeks must each have ≥30 valid trips, pooled baseline ≥150 and current ≥75. Require ≥5 percentage points increase and ≥10 excess timeouts. P1 ≥50 excess, P2 ≥25, P3 otherwise. Thresholds are analyst choices. The short sample uses one week, ≥100 valid per slot on both dates and ≥5 pp increase. Original case priorities are manual triage labels.
- [zones.py](zones.py) builds simplified SVG paths and joins tax-lot points to TLC polygons by LocationID. 262 NYC zones mapped, 259 observed. IDs 103–105 have no pickups. Outside/unknown IDs stay in totals. 132 and 138 are airports. Other areas require ≥30 matched lots and ≥100,000 ft². Classify by office + retail ≥40% or residential ≥70% of residential + commercial floor space. Remaining areas are mixed or insufficient. PLUTO 26v3 is a later land-use proxy, not a historical 2025 classification or a passenger-purpose label. To rebuild, put taxi_zones.zip and [pluto.csv](https://data.cityofnewyork.us/resource/64uk-42ks.csv?$select=xcoord,ycoord,resarea,comarea,officearea,retailarea,version&$limit=1500000&$order=bbl) beside the source data and run `python zones.py` before run.py. The public PLUTO endpoint can change.
- [Power BI](PowerBI/MonthlyOps.pbix) imports 185,743 zone-hour rows, 380 alerts and 3,800 longest-wait examples (10 per alert). The second page filters examples by alert slot. To relocate the data run `python powerbi_month.py` from monthly, open PowerBI/MonthlyOps.pbip in Desktop, refresh and save as PBIX. The web console retains full drill-through and exact quantiles.

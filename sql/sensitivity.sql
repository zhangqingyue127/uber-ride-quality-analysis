-- Four complete Thursday-Wednesday periods inside the monthly release.
WITH screened AS (
 SELECT PULocationID zone_id, request_datetime::date d,
 CASE WHEN request_datetime<=pickup_datetime AND pickup_datetime<=dropoff_datetime
 THEN epoch(pickup_datetime-request_datetime) END wait_s
 FROM 'data/raw/fhvhv_tripdata_2025-01.parquet'
 WHERE hvfhs_license_num='HV0003' AND PULocationID IN (132,161,255)
 AND request_datetime >= '2025-01-02' AND request_datetime < '2025-01-30'
), periods AS (
 SELECT *, DATE '2025-01-02' + (((d-DATE '2025-01-02')//7)*7)::int period_start
 FROM screened
)
SELECT period_start,zone_id,count(*) AS extracted,count(wait_s) AS valid,
 countif(wait_s>900) AS late,countif(wait_s>900)/count(wait_s) AS rate,
 avg(wait_s)/60 AS avg_min,quantile_cont(wait_s,.9)/60 AS p90_min
FROM periods
GROUP BY GROUPING SETS ((),(zone_id),(period_start,zone_id))
ORDER BY period_start NULLS FIRST,zone_id NULLS FIRST;

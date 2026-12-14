-- Run in monthly/ after python run.py.
SELECT day_key, valid, late, 100.0*late/valid AS timeout_pct, p90_min,
       paired, approach_med, boarding_med
FROM 'output/hourly.csv'
WHERE zid=138 AND hr=21 AND isodow(day_key)=1 ORDER BY day_key;

SELECT slot, late, valid, base_late, base_n, delta*100 AS change_pp,
       excess, next_late, next_valid, (next_rate-rate)*100 AS followup_pp
FROM 'output/alerts.csv' WHERE slot='2025-01-20-138-21';

SELECT count(*) AS total, count(wait_s) AS valid,
       countif(pickup_datetime<request_datetime) AS negative_before,
       countif(wait_s<0) AS negative_after,
       avg(epoch(pickup_datetime-request_datetime))/60 AS mean_before,
       avg(wait_s)/60 AS mean_after,
       countif(reversed_time AND minute(request_datetime)%5=0 AND second(request_datetime)=0) AS rounded_invalid,
       countif(wait_s IS NOT NULL AND minute(request_datetime)%5=0 AND second(request_datetime)=0) AS rounded_valid
FROM 'work/sample.parquet';

SELECT ride_id,request_datetime,pickup_datetime,epoch(pickup_datetime-request_datetime) AS raw_seconds,wait_s
FROM 'work/sample.parquet' WHERE ride_id=3093398;

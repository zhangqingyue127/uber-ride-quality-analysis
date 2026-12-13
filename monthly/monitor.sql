CREATE VIEW zones AS SELECT * FROM read_csv_auto('output/zones.csv');
CREATE VIEW validated AS
 SELECT *, (coalesce(delayed,false)::int +
   2*reversed_time::int + 4*missing_time::int + 8*coalesce(bad_distance,false)::int +
   16*coalesce(negative_fare,false)::int + 32*coalesce(high_fare,false)::int +
   64*coalesce(high_speed,false)::int + 128*coalesce(bad_duration,false)::int +
   256*(trip_miles IS NULL OR trip_time IS NULL OR base_passenger_fare IS NULL)::int +
   512*(zid IS NULL OR dest_id IS NULL OR zid NOT BETWEEN 1 AND 265 OR dest_id NOT BETWEEN 1 AND 265)::int
 )::USMALLINT AS flags
 FROM rides;
COPY (SELECT * FROM validated WHERE zid IN (132,161,255) AND request_datetime >= '2025-01-06' AND request_datetime < '2025-01-20')
 TO 'work/sample.parquet' (FORMAT PARQUET);
COPY (SELECT ride_id,day_key,hr,zid,wait_s,flags FROM validated)
 TO 'work/facts.parquet' (FORMAT PARQUET);
CREATE TABLE hourly AS
 SELECT day_key,hr,zid,count(*) AS n,count(wait_s) AS valid,
 sum(wait_s) AS seconds,countif(delayed) AS late,countif(flags>0) AS flagged,
 countif(reversed_time) AS reversed_n, countif(negative_fare) AS negative_n,
 quantile_cont(wait_s,.90)/60 p90_min,median(approach_s)/60 approach_med,median(boarding_s)/60 boarding_med,
 count(approach_s) AS paired
 FROM validated GROUP BY 1,2,3;
CREATE TABLE monitor AS
 WITH hist AS (
 SELECT *,sum(valid) OVER w AS base_n,sum(late) OVER w AS base_late,
 sum(seconds) OVER w AS base_seconds,countif(valid>=30) OVER w AS weeks
 FROM hourly WINDOW w AS (PARTITION BY zid,hr,isodow(day_key) ORDER BY day_key
 RANGE BETWEEN INTERVAL 21 DAYS PRECEDING AND INTERVAL 7 DAYS PRECEDING)
 ), diff AS (
 SELECT *,late/nullif(valid,0) AS rate,base_late/nullif(base_n,0) AS baseline,
 rate-baseline AS delta,late-valid*baseline AS excess FROM hist
 )
 SELECT *,coalesce(weeks>=2 AND base_n>=150 AND valid>=75 AND delta>=.05 AND excess>=10,false) AS alert
 FROM diff;
COPY (SELECT m.*,z.zone,z.borough,z.kind,day_key::varchar||'-'||m.zid||'-'||hr AS slot
 FROM monitor m JOIN zones z USING(zid) ORDER BY day_key,zid,hr)
 TO 'output/hourly.csv' (HEADER);
COPY (SELECT kind,count(*) n,count(wait_s) AS valid,avg(wait_s)/60 AS mean_min,quantile_cont(wait_s,.90)/60 p90_min,
 countif(delayed) AS late,countif(delayed)/count(wait_s) AS rate,countif(flags>0) AS flagged
 FROM validated JOIN zones USING(zid) GROUP BY GROUPING SETS((),(kind)) ORDER BY n DESC)
 TO 'output/segments.csv' (HEADER);

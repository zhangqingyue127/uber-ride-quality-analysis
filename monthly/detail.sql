-- Preserve every HV0003 record. January is defined by pickup in the monthly file.
COPY (
 WITH s AS (
 SELECT file_row_number AS ride_id, pickup_datetime::date AS day_key,
 hour(pickup_datetime) AS hr, PULocationID AS zid, DOLocationID AS dest_id,
 request_datetime,on_scene_datetime,pickup_datetime,dropoff_datetime,
 trip_miles,trip_time,base_passenger_fare,shared_request_flag,
 request_datetime IS NULL OR pickup_datetime IS NULL OR dropoff_datetime IS NULL AS missing_time,
 coalesce(pickup_datetime<request_datetime OR dropoff_datetime<pickup_datetime,false) AS reversed_time
 FROM read_parquet($source,file_row_number=true) WHERE hvfhs_license_num='HV0003'
 ), measured AS (
 SELECT *, CASE WHEN NOT(missing_time OR reversed_time) THEN epoch(pickup_datetime-request_datetime)::BIGINT END AS wait_s,
 CASE WHEN on_scene_datetime BETWEEN request_datetime AND pickup_datetime AND NOT(missing_time OR reversed_time)
 THEN epoch(on_scene_datetime-request_datetime)::BIGINT END AS approach_s
 FROM s
 )
 SELECT *, wait_s-approach_s AS boarding_s,wait_s>900 AS delayed,
 trip_miles<=0 AS bad_distance,trip_time<=0 AS bad_duration,
 base_passenger_fare<0 AS negative_fare,
 trip_miles>=1 AND base_passenger_fare/nullif(trip_miles,0)>30 AS high_fare,
 trip_time>0 AND trip_miles>0 AND wait_s IS NOT NULL AND trip_miles*3600/nullif(trip_time,0)>80 AS high_speed
 FROM measured
) TO 'work/rides.parquet' (FORMAT PARQUET, COMPRESSION ZSTD, ROW_GROUP_SIZE 122880);

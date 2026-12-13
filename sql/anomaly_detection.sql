CREATE TABLE zones AS SELECT * FROM read_csv_auto('data/raw/taxi_zone_lookup.csv');
CREATE TABLE trips AS
WITH joined AS (
 SELECT s.*, coalesce(p.Zone,'Unknown') pickup_zone, coalesce(d.Zone,'Unknown') dropoff_zone,
        p.LocationID IS NULL AS missing_pu, d.LocationID IS NULL AS missing_do,
        coalesce(request_datetime,pickup_datetime)::date service_date,
        hour(request_datetime) request_hour,
        request_datetime IS NULL OR pickup_datetime IS NULL OR dropoff_datetime IS NULL missing_time,
        coalesce(pickup_datetime < request_datetime OR dropoff_datetime < pickup_datetime,false) reversed_time,
        coalesce(trip_miles<=0,false) bad_distance, coalesce(trip_time<=0,false) bad_duration,
        trip_miles IS NULL OR trip_time IS NULL missing_motion,
        base_passenger_fare IS NULL missing_fare,
        base_passenger_fare<0 negative_fare,
        CASE WHEN trip_miles>=1 THEN base_passenger_fare/trip_miles END fare_per_mile
 FROM sampled s LEFT JOIN zones p ON s.PULocationID=p.LocationID
 LEFT JOIN zones d ON s.DOLocationID=d.LocationID
), measured AS (
 SELECT *, CASE WHEN NOT (missing_time OR reversed_time)
         THEN epoch(pickup_datetime-request_datetime) END wait_s,
        CASE WHEN trip_time>0 AND trip_miles>0 AND NOT (missing_time OR reversed_time)
         THEN 3600*trip_miles/trip_time END mph,
        CASE WHEN isodow(service_date)>5 THEN 'Weekend' ELSE 'Weekday' END day_type
 FROM joined
)
SELECT *, wait_s/60 wait_min, wait_s>900 delayed,
       coalesce(mph>80,false) high_speed, coalesce(fare_per_mile>30,false) high_fare
FROM measured;

CREATE TABLE incidents AS
WITH flags AS (
 SELECT file_row_number, unnest([
  CASE WHEN missing_time THEN 'missing_time' END, CASE WHEN reversed_time THEN 'reversed_time' END,
  CASE WHEN missing_pu THEN 'missing_pu' END, CASE WHEN missing_do THEN 'missing_do' END,
  CASE WHEN bad_distance THEN 'bad_distance' END, CASE WHEN bad_duration THEN 'bad_duration' END,
  CASE WHEN missing_motion THEN 'missing_motion' END, CASE WHEN missing_fare THEN 'missing_fare' END,
  CASE WHEN negative_fare THEN 'negative_fare' END, CASE WHEN high_fare THEN 'high_fare' END,
  CASE WHEN high_speed THEN 'high_speed' END, CASE WHEN delayed THEN 'long_wait' END,
  CASE WHEN duplicate_row THEN 'duplicate_row' END]) AS rule
 FROM trips
)
SELECT rule, CASE WHEN rule='long_wait' THEN 'Experience'
 WHEN rule IN ('high_speed','high_fare','negative_fare') THEN 'Review' ELSE 'Data' END category,
 t.file_row_number,pickup_zone,dropoff_zone,service_date,request_datetime,pickup_datetime,dropoff_datetime,
 wait_min,trip_miles,trip_time,mph,base_passenger_fare,fare_per_mile,
 row_number() OVER (PARTITION BY rule ORDER BY
 CASE rule WHEN 'long_wait' THEN wait_min WHEN 'high_speed' THEN mph
 WHEN 'high_fare' THEN fare_per_mile END DESC, file_row_number) AS review_order
FROM flags JOIN trips t USING(file_row_number) WHERE rule IS NOT NULL;

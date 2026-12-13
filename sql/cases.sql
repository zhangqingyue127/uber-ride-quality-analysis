-- Run after anomaly_detection.sql. Profile each time interval separately.
CREATE TABLE airport AS
WITH a AS (
 SELECT *,on_scene_datetime BETWEEN request_datetime AND pickup_datetime AS usable
 FROM trips WHERE PULocationID=132 AND request_hour=0 AND isodow(service_date)=1
)
SELECT service_date,count(*) records,count(wait_s) valid,countif(delayed) late,
       quantile_cont(wait_min,0.9) p90_min,countif(usable) usable_arrivals,
       median(epoch(on_scene_datetime-request_datetime)/60) FILTER(WHERE usable) before_min,
       median(epoch(pickup_datetime-on_scene_datetime)/60) FILTER(WHERE usable) after_min,
       countif(shared_request_flag='Y') shared_requests
FROM a GROUP BY 1 ORDER BY 1;

CREATE TABLE diagnostics AS
SELECT pickup_zone, count(*) records, countif(pickup_datetime<request_datetime) early,
 countif(dropoff_datetime<pickup_datetime) reversed_dropoff,
 countif(reversed_time AND second(request_datetime)=0 AND minute(request_datetime)%5=0) early_round5,
 countif(wait_s IS NOT NULL AND second(request_datetime)=0 AND minute(request_datetime)%5=0) valid_round5,
 countif(negative_fare) negative, countif(high_fare) expensive,
 countif(bad_distance) nonpositive_miles
FROM trips GROUP BY 1 ORDER BY 1;

CREATE TABLE examples AS
SELECT file_row_number,pickup_zone,request_datetime,on_scene_datetime,pickup_datetime,dropoff_datetime,
       trip_miles,base_passenger_fare,wait_min FROM trips
WHERE file_row_number IN (7686422,3093398,3409924) ORDER BY file_row_number DESC;

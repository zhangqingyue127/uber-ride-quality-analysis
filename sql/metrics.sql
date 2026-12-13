CREATE MACRO delay_fraction(n,k) AS k / nullif(n,0);
CREATE VIEW kpis AS
SELECT service_date, pickup_zone, request_hour, day_type,
 grouping_id(service_date,pickup_zone,request_hour,day_type) AS grain,
 count(*) records, count(wait_s) valid, sum(wait_s) total_seconds,
 avg(wait_min) avg_min, quantile_cont(wait_min,0.90) p90_min,
 countif(delayed) late, delay_fraction(count(wait_s),countif(delayed)) rate
FROM trips
GROUP BY GROUPING SETS ((),(pickup_zone),(request_hour),(day_type),(day_type,request_hour),
 (service_date),(pickup_zone,request_hour),(service_date,pickup_zone,request_hour,day_type));
CREATE TABLE hourly AS SELECT * EXCLUDE(grain) FROM kpis WHERE grain=0;

CREATE TABLE risk AS
SELECT pickup_zone, valid, avg_min, p90_min, late, rate,
 rank() OVER (ORDER BY rate DESC) rate_rank, rank() OVER (ORDER BY late DESC) impact_rank
FROM kpis WHERE grain=11 AND valid>=100 ORDER BY impact_rank;

CREATE TABLE weekly AS
WITH grouped AS (
 SELECT date_trunc('week',service_date) AS week_start, pickup_zone, count(wait_s) valid,
        avg(wait_min) avg_min, countif(delayed) late, late/nullif(valid,0) rate
 FROM trips GROUP BY 1,2
)
SELECT *, rate-lag(rate) OVER w AS rate_delta, avg_min-lag(avg_min) OVER w AS wait_delta
FROM grouped WINDOW w AS (PARTITION BY pickup_zone ORDER BY week_start)
ORDER BY week_start,pickup_zone;

CREATE TABLE spikes AS
SELECT a.pickup_zone, a.service_date, a.request_hour, a.valid, a.late, a.rate,
 b.valid prior_valid,b.late prior_late,b.rate prior_rate,a.rate-b.rate change_fraction
FROM hourly a JOIN hourly b ON a.pickup_zone=b.pickup_zone
 AND a.request_hour=b.request_hour AND a.service_date=b.service_date+7
WHERE least(a.valid,b.valid)>=100 ORDER BY change_fraction DESC;

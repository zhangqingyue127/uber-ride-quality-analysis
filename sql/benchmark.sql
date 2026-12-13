SELECT pickup_zone,count(wait_s),countif(delayed),sum(wait_s) FROM read_csv_auto('data/benchmark/base.csv') WHERE true GROUP BY 1 ORDER BY 1;
SELECT pickup_zone,count(wait_s),countif(delayed),sum(wait_s) FROM 'data/benchmark/base.parquet' WHERE true GROUP BY 1 ORDER BY 1;
SELECT pickup_zone,count(wait_s),countif(delayed),sum(wait_s) FROM read_parquet('data/benchmark/daily/*/*.parquet', hive_partitioning=true) WHERE true GROUP BY 1 ORDER BY 1;
SELECT pickup_zone,sum(valid),sum(late),sum(total_seconds) FROM 'data/benchmark/hourly.parquet' WHERE true GROUP BY 1 ORDER BY 1;
SELECT request_hour,count(wait_s),countif(delayed),sum(wait_s) FROM read_csv_auto('data/benchmark/base.csv') WHERE service_date=DATE '2025-01-15' GROUP BY 1 ORDER BY 1;
SELECT request_hour,count(wait_s),countif(delayed),sum(wait_s) FROM 'data/benchmark/base.parquet' WHERE service_date=DATE '2025-01-15' GROUP BY 1 ORDER BY 1;
SELECT request_hour,count(wait_s),countif(delayed),sum(wait_s) FROM read_parquet('data/benchmark/daily/*/*.parquet', hive_partitioning=true) WHERE service_date=DATE '2025-01-15' GROUP BY 1 ORDER BY 1;
SELECT request_hour,sum(valid),sum(late),sum(total_seconds) FROM 'data/benchmark/hourly.parquet' WHERE service_date=DATE '2025-01-15' GROUP BY 1 ORDER BY 1;

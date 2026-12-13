-- file_row_number is zero-based within the pinned source, not a booking ID.
CREATE TABLE sampled AS
SELECT * FROM read_parquet('data/raw/fhvhv_tripdata_2025-01.parquet', file_row_number=true)
WHERE hvfhs_license_num='HV0003'
  AND coalesce(request_datetime,pickup_datetime) >= TIMESTAMP '2025-01-06'
  AND coalesce(request_datetime,pickup_datetime) < TIMESTAMP '2025-01-20'
  AND PULocationID IN (132,161,255);


SELECT count(*) monthly_records,
 countif(hvfhs_license_num='HV0003') uber_file_rows,
 countif(hvfhs_license_num='HV0003' AND PULocationID IN (132,161,255)
   AND request_datetime>='2025-01-02' AND request_datetime<'2025-01-30') four_week_sample,
 countif(hvfhs_license_num='HV0003' AND request_datetime>='2025-01-02'
   AND request_datetime<'2025-01-30') four_week_all_zones
FROM 'data/raw/fhvhv_tripdata_2025-01.parquet';

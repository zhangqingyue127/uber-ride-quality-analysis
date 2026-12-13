-- Future observations are joined only after the queue has been frozen.
CREATE TABLE alerts AS
 SELECT m.*,z.zone,z.kind,m.day_key::varchar||'-'||m.zid||'-'||m.hr AS slot,
 a.valid AS next_valid,a.late AS next_late,a.late/nullif(a.valid,0) AS next_rate,
 CASE WHEN m.excess>=50 THEN 'P1' WHEN m.excess>=25 THEN 'P2' ELSE 'P3' END AS priority
 FROM monitor m JOIN zones z USING(zid)
 LEFT JOIN hourly a ON a.zid=m.zid AND a.hr=m.hr AND a.day_key=m.day_key+7
 WHERE m.alert ORDER BY m.excess DESC,m.day_key,m.hr,m.zid;
COPY alerts TO 'output/alerts.csv' (HEADER);
COPY (SELECT a.slot,a.priority,a.zone,a.kind,r.ride_id,r.request_datetime,r.on_scene_datetime,
 r.pickup_datetime,r.dropoff_datetime,r.wait_s,r.approach_s,r.boarding_s,r.flags,r.trip_miles,r.base_passenger_fare
 FROM validated r JOIN alerts a USING(day_key,hr,zid) WHERE r.delayed
 QUALIFY row_number() OVER(PARTITION BY a.slot ORDER BY r.wait_s DESC,r.ride_id)<=10
 ORDER BY a.slot,r.wait_s DESC) TO 'output/priority.csv' (HEADER);
COPY (SELECT a.slot,a.zone,a.day_key,a.hr,a.priority,a.valid,a.late,a.baseline,a.rate,a.excess,
 a.next_valid,a.next_rate,'Open' AS review_status,'Unassigned' AS owner,
 NULL::varchar AS intervention_date,NULL::varchar AS evidence,NULL::varchar AS outcome
 FROM alerts a ORDER BY a.excess DESC) TO 'output/followup_template.csv' (HEADER);

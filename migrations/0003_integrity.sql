CREATE INDEX movements_date ON inventory_movements(business_date);
CREATE INDEX transaction_date ON transaction_logs(business_date);
CREATE INDEX sale_date ON sales(business_date);
CREATE INDEX unit_serial_location ON inventory_units(location_id,status,business_date);
CREATE INDEX login_expiry ON login_limits(expires);
CREATE INDEX session_expiry ON sessions(expires);
CREATE TRIGGER trade_hold_edit BEFORE UPDATE OF data ON inventory_units
WHEN EXISTS(SELECT 1 FROM trade_in_transactions WHERE status='Under Inspection' AND json_extract(data,'$.imei') IN (NEW.imei,NEW.imei2) AND id<>coalesce(json_extract(NEW.data,'$.trade'),'')) BEGIN SELECT RAISE(ABORT,'IMEI duplicate'); END;
CREATE TRIGGER transaction_immutable BEFORE UPDATE ON transaction_logs BEGIN SELECT RAISE(ABORT,'append only'); END;
CREATE TRIGGER transaction_permanent BEFORE DELETE ON transaction_logs BEGIN SELECT RAISE(ABORT,'append only'); END;

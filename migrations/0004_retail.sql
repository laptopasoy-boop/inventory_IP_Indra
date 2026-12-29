PRAGMA defer_foreign_keys=ON;
CREATE TABLE inventory_next(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 model_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.model')) VIRTUAL REFERENCES iphone_models(id),
 capacity_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.capacity')) VIRTUAL REFERENCES capacities(id),
 color_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.color')) VIRTUAL REFERENCES colors(id),
 type_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.type')) VIRTUAL REFERENCES iphone_types(id),
 condition_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.condition')) VIRTUAL REFERENCES conditions(id),
 grade_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.grade')) VIRTUAL REFERENCES unit_grades(id),
 supplier_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.supplier')) VIRTUAL REFERENCES suppliers(id),
 location_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.location')) VIRTUAL REFERENCES storage_locations(id),
 warranty_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.warranty')) VIRTUAL REFERENCES warranty_types(id),
 imei TEXT GENERATED ALWAYS AS (json_extract(data,'$.imei')) VIRTUAL CHECK(imei IS NULL OR (length(imei) IN (4,15) AND imei NOT GLOB '*[^0-9]*')),
 imei2 TEXT GENERATED ALWAYS AS (json_extract(data,'$.imei2')) VIRTUAL UNIQUE CHECK(imei2 IS NULL OR (length(imei2)=15 AND imei2 NOT GLOB '*[^0-9]*' AND imei2<>imei)),
 serial TEXT GENERATED ALWAYS AS (json_extract(data,'$.serial')) VIRTUAL COLLATE NOCASE UNIQUE,
 cost INTEGER GENERATED ALWAYS AS (json_extract(data,'$.cost')) VIRTUAL NOT NULL CHECK(cost>=0)
);
CREATE TABLE inventory_copy AS SELECT id,status,version,created_by,created_at,updated_at,data FROM inventory_units;
DROP TABLE inventory_units;
ALTER TABLE inventory_next RENAME TO inventory_units;
INSERT INTO inventory_units(id,status,version,created_by,created_at,updated_at,data) SELECT id,status,version,created_by,created_at,updated_at,data FROM inventory_copy;
DROP TABLE inventory_copy;
CREATE INDEX inventory_units_status ON inventory_units(status,business_date);
CREATE INDEX inventory_units_model_id ON inventory_units(model_id);
CREATE INDEX inventory_units_capacity_id ON inventory_units(capacity_id);
CREATE INDEX inventory_units_color_id ON inventory_units(color_id);
CREATE INDEX inventory_units_type_id ON inventory_units(type_id);
CREATE INDEX inventory_units_condition_id ON inventory_units(condition_id);
CREATE INDEX inventory_units_grade_id ON inventory_units(grade_id);
CREATE INDEX inventory_units_supplier_id ON inventory_units(supplier_id);
CREATE INDEX inventory_units_location_id ON inventory_units(location_id);
CREATE INDEX inventory_units_warranty_id ON inventory_units(warranty_id);
CREATE UNIQUE INDEX full_imei ON inventory_units(imei) WHERE length(imei)=15;
CREATE INDEX unit_fifo ON inventory_units(business_date,status);
CREATE INDEX unit_serial_location ON inventory_units(location_id,status,business_date);
CREATE TRIGGER imei_insert BEFORE INSERT ON inventory_units WHEN EXISTS(SELECT 1 FROM inventory_units WHERE imei=NEW.imei2 OR imei2=NEW.imei) BEGIN SELECT RAISE(ABORT,'IMEI duplicate'); END;
CREATE TRIGGER imei_update BEFORE UPDATE ON inventory_units WHEN EXISTS(SELECT 1 FROM inventory_units WHERE id<>NEW.id AND (imei=NEW.imei2 OR imei2=NEW.imei)) BEGIN SELECT RAISE(ABORT,'IMEI duplicate'); END;
CREATE TRIGGER trade_hold BEFORE INSERT ON inventory_units WHEN EXISTS(SELECT 1 FROM trade_in_transactions WHERE length(json_extract(data,'$.imei'))=15 AND status='Under Inspection' AND json_extract(data,'$.imei') IN (NEW.imei,NEW.imei2) AND id<>coalesce(json_extract(NEW.data,'$.trade'),'')) BEGIN SELECT RAISE(ABORT,'IMEI duplicate'); END;
CREATE TRIGGER trade_hold_edit BEFORE UPDATE OF data ON inventory_units
WHEN EXISTS(SELECT 1 FROM trade_in_transactions WHERE length(json_extract(data,'$.imei'))=15 AND status='Under Inspection' AND json_extract(data,'$.imei') IN (NEW.imei,NEW.imei2) AND id<>coalesce(json_extract(NEW.data,'$.trade'),'')) BEGIN SELECT RAISE(ABORT,'IMEI duplicate'); END;
DROP INDEX trade_imei;
CREATE UNIQUE INDEX trade_imei ON trade_in_transactions(json_extract(data,'$.imei')) WHERE status='Under Inspection' AND length(json_extract(data,'$.imei'))=15;
DROP INDEX one_line;
CREATE UNIQUE INDEX one_line ON stock_opname_details(session_id,coalesce(unit_id,json_extract(data,'$.imei')));
CREATE TABLE bank_accounts(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 name TEXT GENERATED ALWAYS AS (json_extract(data,'$.name')) VIRTUAL COLLATE NOCASE UNIQUE NOT NULL
);

CREATE TABLE invoice_links(token_hash TEXT PRIMARY KEY,sale_id TEXT NOT NULL REFERENCES sales(id),sale_version INTEGER NOT NULL,expires INTEGER NOT NULL,pdf BLOB NOT NULL);
CREATE INDEX invoice_expiry ON invoice_links(expires);
CREATE INDEX payment_destination ON payments(json_extract(data,'$.account'),json_extract(data,'$.settles'));
INSERT OR IGNORE INTO bank_accounts(id,status,created_by,data) SELECT 'bank_accounts-0','Active',id,'{"name":"Kas tunai","opening":0}' FROM users WHERE role='admin' LIMIT 1;
INSERT OR IGNORE INTO payment_methods(id,status,created_by,data) SELECT 'payment_methods-8','Active',id,'{"name":"Akulaku PayLater","delay":1}' FROM users WHERE role='admin' LIMIT 1;
INSERT OR IGNORE INTO conditions(id,status,created_by,data) SELECT 'conditions-0','Active',id,'{"name":"Baru"}' FROM users WHERE role='admin' LIMIT 1;
INSERT OR IGNORE INTO conditions(id,status,created_by,data) SELECT 'conditions-1','Active',id,'{"name":"Bekas"}' FROM users WHERE role='admin' LIMIT 1;
UPDATE inventory_units SET status='Available', version=version+1, data=json_remove(data,'$.reservation') WHERE status='Reserved';
UPDATE reservations SET status='Cancelled',version=version+1 WHERE status='Reserved';

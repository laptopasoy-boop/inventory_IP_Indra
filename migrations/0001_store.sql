PRAGMA foreign_keys=ON;
CREATE TABLE roles(id TEXT PRIMARY KEY);
CREATE TABLE permissions(id TEXT PRIMARY KEY);
CREATE TABLE role_permissions(role TEXT REFERENCES roles,permission TEXT REFERENCES permissions, PRIMARY KEY(role,permission));
INSERT INTO roles VALUES('admin'),('staff');
INSERT INTO permissions VALUES('operations'),('reports'),('finance'),('manage');
INSERT INTO role_permissions VALUES('admin','manage'),('admin','operations'),('admin','finance'),('admin','reports'),('staff','operations'),('staff','reports');
CREATE TABLE users(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL COLLATE NOCASE, password_hash TEXT NOT NULL,role TEXT NOT NULL REFERENCES roles,status TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,created_by TEXT REFERENCES users,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP,data TEXT NOT NULL CHECK(json_valid(data)));
CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users, expires INTEGER NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX session_user ON sessions(user_id);
CREATE TABLE login_limits(key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE assertions(ok INTEGER NOT NULL CHECK(ok=1));
CREATE TABLE requests(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users,digest TEXT NOT NULL,result TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE audit_logs(id INTEGER PRIMARY KEY AUTOINCREMENT,created_by TEXT REFERENCES users,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,module TEXT NOT NULL,action TEXT NOT NULL,ref TEXT,before_data TEXT,after_data TEXT);
CREATE INDEX audit_time ON audit_logs(created_at,created_by);
CREATE TRIGGER audit_immutable BEFORE UPDATE ON audit_logs BEGIN SELECT RAISE(ABORT,'append only'); END;
CREATE TRIGGER audit_permanent BEFORE DELETE ON audit_logs BEGIN SELECT RAISE(ABORT,'append only'); END;
CREATE TABLE iphone_models(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 name TEXT GENERATED ALWAYS AS (json_extract(data,'$.name')) VIRTUAL COLLATE NOCASE UNIQUE NOT NULL
);
CREATE INDEX iphone_models_status ON iphone_models(status,created_at);

CREATE TABLE capacities(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 name TEXT GENERATED ALWAYS AS (json_extract(data,'$.name')) VIRTUAL COLLATE NOCASE UNIQUE NOT NULL
);
CREATE INDEX capacities_status ON capacities(status,created_at);

CREATE TABLE colors(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 name TEXT GENERATED ALWAYS AS (json_extract(data,'$.name')) VIRTUAL COLLATE NOCASE UNIQUE NOT NULL
);
CREATE INDEX colors_status ON colors(status,created_at);

CREATE TABLE iphone_types(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 name TEXT GENERATED ALWAYS AS (json_extract(data,'$.name')) VIRTUAL COLLATE NOCASE UNIQUE NOT NULL
);
CREATE INDEX iphone_types_status ON iphone_types(status,created_at);

CREATE TABLE unit_grades(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 name TEXT GENERATED ALWAYS AS (json_extract(data,'$.name')) VIRTUAL COLLATE NOCASE UNIQUE NOT NULL
);
CREATE INDEX unit_grades_status ON unit_grades(status,created_at);

CREATE TABLE conditions(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 name TEXT GENERATED ALWAYS AS (json_extract(data,'$.name')) VIRTUAL COLLATE NOCASE UNIQUE NOT NULL
);
CREATE INDEX conditions_status ON conditions(status,created_at);

CREATE TABLE suppliers(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 name TEXT GENERATED ALWAYS AS (json_extract(data,'$.name')) VIRTUAL COLLATE NOCASE UNIQUE NOT NULL
);
CREATE INDEX suppliers_status ON suppliers(status,created_at);

CREATE TABLE customers(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 name TEXT GENERATED ALWAYS AS (json_extract(data,'$.name')) VIRTUAL COLLATE NOCASE UNIQUE NOT NULL
);
CREATE INDEX customers_status ON customers(status,created_at);

CREATE TABLE storage_locations(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 name TEXT GENERATED ALWAYS AS (json_extract(data,'$.name')) VIRTUAL COLLATE NOCASE UNIQUE NOT NULL
);
CREATE INDEX storage_locations_status ON storage_locations(status,created_at);

CREATE TABLE payment_methods(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 name TEXT GENERATED ALWAYS AS (json_extract(data,'$.name')) VIRTUAL COLLATE NOCASE UNIQUE NOT NULL
);
CREATE INDEX payment_methods_status ON payment_methods(status,created_at);

CREATE TABLE warranty_types(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 name TEXT GENERATED ALWAYS AS (json_extract(data,'$.name')) VIRTUAL COLLATE NOCASE UNIQUE NOT NULL
);
CREATE INDEX warranty_types_status ON warranty_types(status,created_at);

CREATE TABLE return_reasons(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 name TEXT GENERATED ALWAYS AS (json_extract(data,'$.name')) VIRTUAL COLLATE NOCASE UNIQUE NOT NULL
);
CREATE INDEX return_reasons_status ON return_reasons(status,created_at);

CREATE TABLE adjustment_reasons(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 name TEXT GENERATED ALWAYS AS (json_extract(data,'$.name')) VIRTUAL COLLATE NOCASE UNIQUE NOT NULL
);
CREATE INDEX adjustment_reasons_status ON adjustment_reasons(status,created_at);

CREATE TABLE inventory_units(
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
 imei TEXT GENERATED ALWAYS AS (json_extract(data,'$.imei')) VIRTUAL NOT NULL UNIQUE CHECK(length(imei)=15 AND imei NOT GLOB '*[^0-9]*'),
 imei2 TEXT GENERATED ALWAYS AS (json_extract(data,'$.imei2')) VIRTUAL UNIQUE CHECK(imei2 IS NULL OR (length(imei2)=15 AND imei2 NOT GLOB '*[^0-9]*' AND imei2<>imei)),
 serial TEXT GENERATED ALWAYS AS (json_extract(data,'$.serial')) VIRTUAL COLLATE NOCASE UNIQUE,
 cost INTEGER GENERATED ALWAYS AS (json_extract(data,'$.cost')) VIRTUAL NOT NULL CHECK(cost>=0)
);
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
CREATE TABLE inventory_movements(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 unit_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.unit')) VIRTUAL REFERENCES inventory_units(id)
);
CREATE INDEX inventory_movements_status ON inventory_movements(status,business_date);
CREATE INDEX inventory_movements_unit_id ON inventory_movements(unit_id);
CREATE TABLE stock_in_transactions(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 supplier_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.supplier')) VIRTUAL REFERENCES suppliers(id)
);
CREATE INDEX stock_in_transactions_status ON stock_in_transactions(status,business_date);
CREATE INDEX stock_in_transactions_supplier_id ON stock_in_transactions(supplier_id);
CREATE TABLE stock_in_details(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 receipt_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.receipt')) VIRTUAL REFERENCES stock_in_transactions(id),
 unit_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.unit')) VIRTUAL REFERENCES inventory_units(id)
);
CREATE INDEX stock_in_details_status ON stock_in_details(status,business_date);
CREATE INDEX stock_in_details_receipt_id ON stock_in_details(receipt_id);
CREATE INDEX stock_in_details_unit_id ON stock_in_details(unit_id);
CREATE TABLE stock_out_transactions(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 sale_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.sale')) VIRTUAL REFERENCES sales(id)
);
CREATE INDEX stock_out_transactions_status ON stock_out_transactions(status,business_date);
CREATE INDEX stock_out_transactions_sale_id ON stock_out_transactions(sale_id);
CREATE TABLE stock_out_details(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 sale_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.sale')) VIRTUAL REFERENCES sales(id),
 unit_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.unit')) VIRTUAL REFERENCES inventory_units(id)
);
CREATE INDEX stock_out_details_status ON stock_out_details(status,business_date);
CREATE INDEX stock_out_details_sale_id ON stock_out_details(sale_id);
CREATE INDEX stock_out_details_unit_id ON stock_out_details(unit_id);
CREATE TABLE sales(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 customer_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.customer')) VIRTUAL REFERENCES customers(id)
);
CREATE INDEX sales_status ON sales(status,business_date);
CREATE INDEX sales_customer_id ON sales(customer_id);
CREATE TABLE sale_details(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 sale_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.sale')) VIRTUAL REFERENCES sales(id),
 unit_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.unit')) VIRTUAL REFERENCES inventory_units(id)
);
CREATE INDEX sale_details_status ON sale_details(status,business_date);
CREATE INDEX sale_details_sale_id ON sale_details(sale_id);
CREATE INDEX sale_details_unit_id ON sale_details(unit_id);
CREATE TABLE payments(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 sale_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.sale')) VIRTUAL REFERENCES sales(id),
 method_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.method')) VIRTUAL REFERENCES payment_methods(id)
);
CREATE INDEX payments_status ON payments(status,business_date);
CREATE INDEX payments_sale_id ON payments(sale_id);
CREATE INDEX payments_method_id ON payments(method_id);
CREATE TABLE reservations(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 unit_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.unit')) VIRTUAL REFERENCES inventory_units(id),
 customer_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.customer')) VIRTUAL REFERENCES customers(id)
);
CREATE INDEX reservations_status ON reservations(status,business_date);
CREATE INDEX reservations_unit_id ON reservations(unit_id);
CREATE INDEX reservations_customer_id ON reservations(customer_id);
CREATE TABLE stock_opname_sessions(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 location_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.location')) VIRTUAL REFERENCES storage_locations(id)
);
CREATE INDEX stock_opname_sessions_status ON stock_opname_sessions(status,business_date);
CREATE INDEX stock_opname_sessions_location_id ON stock_opname_sessions(location_id);
CREATE TABLE stock_opname_details(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 session_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.session')) VIRTUAL REFERENCES stock_opname_sessions(id),
 unit_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.unit')) VIRTUAL REFERENCES inventory_units(id)
);
CREATE INDEX stock_opname_details_status ON stock_opname_details(status,business_date);
CREATE INDEX stock_opname_details_session_id ON stock_opname_details(session_id);
CREATE INDEX stock_opname_details_unit_id ON stock_opname_details(unit_id);
CREATE TABLE stock_adjustments(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 unit_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.unit')) VIRTUAL REFERENCES inventory_units(id),
 reason_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.reason')) VIRTUAL REFERENCES adjustment_reasons(id)
);
CREATE INDEX stock_adjustments_status ON stock_adjustments(status,business_date);
CREATE INDEX stock_adjustments_unit_id ON stock_adjustments(unit_id);
CREATE INDEX stock_adjustments_reason_id ON stock_adjustments(reason_id);
CREATE TABLE stock_transfers(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 unit_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.unit')) VIRTUAL REFERENCES inventory_units(id),
 location_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.location')) VIRTUAL REFERENCES storage_locations(id),
 destination_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.destination')) VIRTUAL REFERENCES storage_locations(id)
);
CREATE INDEX stock_transfers_status ON stock_transfers(status,business_date);
CREATE INDEX stock_transfers_unit_id ON stock_transfers(unit_id);
CREATE INDEX stock_transfers_location_id ON stock_transfers(location_id);
CREATE INDEX stock_transfers_destination_id ON stock_transfers(destination_id);
CREATE TABLE returns(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 sale_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.sale')) VIRTUAL REFERENCES sales(id),
 unit_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.unit')) VIRTUAL REFERENCES inventory_units(id),
 returnReason_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.returnReason')) VIRTUAL REFERENCES return_reasons(id),
 condition_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.condition')) VIRTUAL REFERENCES conditions(id)
);
CREATE INDEX returns_status ON returns(status,business_date);
CREATE INDEX returns_sale_id ON returns(sale_id);
CREATE INDEX returns_unit_id ON returns(unit_id);
CREATE INDEX returns_returnReason_id ON returns(returnReason_id);
CREATE INDEX returns_condition_id ON returns(condition_id);
CREATE TABLE warranty_records(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 sale_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.sale')) VIRTUAL REFERENCES sales(id),
 unit_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.unit')) VIRTUAL REFERENCES inventory_units(id),
 warranty_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.warranty')) VIRTUAL REFERENCES warranty_types(id)
);
CREATE INDEX warranty_records_status ON warranty_records(status,business_date);
CREATE INDEX warranty_records_sale_id ON warranty_records(sale_id);
CREATE INDEX warranty_records_unit_id ON warranty_records(unit_id);
CREATE INDEX warranty_records_warranty_id ON warranty_records(warranty_id);
CREATE TABLE trade_in_transactions(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 sale_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.sale')) VIRTUAL REFERENCES sales(id),
 unit_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.unit')) VIRTUAL REFERENCES inventory_units(id),
 condition_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.condition')) VIRTUAL REFERENCES conditions(id)
);
CREATE INDEX trade_in_transactions_status ON trade_in_transactions(status,business_date);
CREATE INDEX trade_in_transactions_sale_id ON trade_in_transactions(sale_id);
CREATE INDEX trade_in_transactions_unit_id ON trade_in_transactions(unit_id);
CREATE INDEX trade_in_transactions_condition_id ON trade_in_transactions(condition_id);
CREATE TABLE transaction_logs(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL
);
CREATE INDEX transaction_logs_status ON transaction_logs(status,business_date);

CREATE TABLE app_settings(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL
);
CREATE INDEX app_settings_status ON app_settings(status,business_date);

CREATE TABLE warranty_claims(
 id TEXT PRIMARY KEY,status TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users,created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 business_date TEXT GENERATED ALWAYS AS (json_extract(data,'$.date')) VIRTUAL NOT NULL,
 record_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.record')) VIRTUAL REFERENCES warranty_records(id)
);
CREATE INDEX warranty_claims_status ON warranty_claims(status,business_date);
CREATE INDEX warranty_claims_record_id ON warranty_claims(record_id);
CREATE UNIQUE INDEX active_reservation ON reservations(unit_id) WHERE status='Reserved';
CREATE UNIQUE INDEX one_line ON stock_opname_details(session_id,json_extract(data,'$.imei'));
CREATE UNIQUE INDEX active_sale ON sale_details(unit_id) WHERE status='Sold';
CREATE INDEX unit_fifo ON inventory_units(business_date, status);
CREATE INDEX moves_ref ON inventory_movements(json_extract(data,'$.ref'));
CREATE TRIGGER imei_insert BEFORE INSERT ON inventory_units WHEN EXISTS(SELECT 1 FROM inventory_units WHERE imei=NEW.imei2 OR imei2=NEW.imei) BEGIN SELECT RAISE(ABORT,'IMEI duplicate'); END;
CREATE TRIGGER imei_update BEFORE UPDATE ON inventory_units WHEN EXISTS(SELECT 1 FROM inventory_units WHERE id<>NEW.id AND (imei=NEW.imei2 OR imei2=NEW.imei)) BEGIN SELECT RAISE(ABORT,'IMEI duplicate'); END;
CREATE TRIGGER ledger_immutable BEFORE UPDATE ON inventory_movements BEGIN SELECT RAISE(ABORT,'append only'); END;
CREATE TRIGGER ledger_permanent BEFORE DELETE ON inventory_movements BEGIN SELECT RAISE(ABORT,'append only'); END;

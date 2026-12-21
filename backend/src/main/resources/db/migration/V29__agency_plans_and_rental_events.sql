-- Offres des agences de location (Agence Pro / Agence Premium) et statistiques de leurs véhicules.
ALTER TABLE users ADD COLUMN agency_plan VARCHAR(20);
ALTER TABLE users ADD COLUMN agency_plan_until TIMESTAMPTZ;

CREATE TABLE rental_events (
    id BIGSERIAL PRIMARY KEY,
    vehicle_id BIGINT NOT NULL REFERENCES rental_vehicles(id) ON DELETE CASCADE,
    agency_id BIGINT NOT NULL REFERENCES rental_agencies(id) ON DELETE CASCADE,
    type VARCHAR(20) NOT NULL,
    created_at TIMESTAMP NOT NULL
);

CREATE INDEX rental_events_agency_created_idx ON rental_events(agency_id, created_at);

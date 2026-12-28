-- Contacts d'agences (WhatsApp, appel, e-mail) faits par un utilisateur connecté : ils ouvrent le droit
-- de laisser un avis sur l'agence. Colonne facultative : les visites anonymes et l'historique restent sans utilisateur.
ALTER TABLE rental_events ADD COLUMN user_id BIGINT REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX rental_events_user_agency_idx ON rental_events(user_id, agency_id);

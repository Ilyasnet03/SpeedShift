-- Favoris enregistrés sur le serveur (jusqu'ici seulement dans le navigateur) : nécessaires pour
-- prévenir un utilisateur quand une annonce qu'il suit baisse de prix.
CREATE TABLE favorites (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    listing_id BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_favorites UNIQUE (user_id, listing_id)
);
CREATE INDEX idx_favorites_listing ON favorites (listing_id);

-- Alertes de recherche : une notification à chaque nouvelle annonce qui correspond.
CREATE TABLE saved_searches (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category VARCHAR(80),
    city VARCHAR(120),
    query VARCHAR(120),
    price_min NUMERIC(12, 2),
    price_max NUMERIC(12, 2),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_notified_at TIMESTAMP
);
CREATE INDEX idx_saved_searches_user ON saved_searches (user_id);
CREATE INDEX idx_saved_searches_category ON saved_searches (category);

-- Baisse de prix : ancien prix affiché barré pendant quelques jours.
ALTER TABLE listings ADD COLUMN previous_price NUMERIC(12, 2);
ALTER TABLE listings ADD COLUMN price_dropped_at TIMESTAMP;

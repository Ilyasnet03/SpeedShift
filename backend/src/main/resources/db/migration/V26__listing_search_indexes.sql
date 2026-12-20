-- Index pour le catalogue paginé (filtre sur le statut, tri par date, prix et boost).
CREATE INDEX IF NOT EXISTS idx_listings_status ON listings (status);
CREATE INDEX IF NOT EXISTS idx_listings_created_at ON listings (created_at);
CREATE INDEX IF NOT EXISTS idx_listings_price ON listings (price);
CREATE INDEX IF NOT EXISTS idx_listings_boosted_until ON listings (boosted_until);
CREATE INDEX IF NOT EXISTS idx_listings_category ON listings (category);

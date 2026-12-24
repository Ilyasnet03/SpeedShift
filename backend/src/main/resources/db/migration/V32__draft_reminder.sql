-- Rappel « brouillon à terminer » (24 h) et suppression automatique des brouillons inactifs (5 jours).
ALTER TABLE listings ADD COLUMN draft_reminded_at TIMESTAMP;
CREATE INDEX idx_listings_draft_updated ON listings (updated_at) WHERE status = 'draft';

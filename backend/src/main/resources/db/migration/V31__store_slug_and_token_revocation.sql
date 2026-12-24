-- Lien propre des boutiques Pro : speedshift.ma/boutique/<slug>.
-- Les boutiques existantes reçoivent leur slug au démarrage (StoreSlugBackfill), à partir de leur nom.
ALTER TABLE dealer_stores ADD COLUMN slug VARCHAR(60);
CREATE UNIQUE INDEX ux_dealer_stores_slug ON dealer_stores (slug);

-- Jetons émis avant cette date refusés (réinitialisation du mot de passe = déconnexion de toutes les sessions).
ALTER TABLE users ADD COLUMN tokens_valid_after TIMESTAMP WITH TIME ZONE;

-- Annonces boostées au choix de l'abonné : Premium 2, Pro 4 (Pro+ : toutes ses annonces).
ALTER TABLE listings ADD COLUMN subscription_boost BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE listings ADD COLUMN subscription_boosted_at TIMESTAMP WITH TIME ZONE;
CREATE INDEX idx_listings_subscription_boost ON listings (seller_id) WHERE subscription_boost;

-- Jusqu'ici toutes les annonces des abonnés Premium / Pro étaient mises en avant :
-- on présélectionne leurs annonces les plus récentes, dans la limite du nouveau quota,
-- pour qu'aucun abonné ne perde sa visibilité au déploiement.
WITH ranked AS (
    SELECT l.id,
           row_number() OVER (PARTITION BY l.seller_id ORDER BY coalesce(l.bumped_at, l.created_at) DESC, l.id DESC) AS rn,
           CASE WHEN u.pro_until > now() THEN 4 ELSE 2 END AS slots
    FROM listings l
    JOIN users u ON u.id = l.seller_id
    WHERE lower(l.status) IN ('published', 'reserved')
      AND ((u.pro_until > now() AND u.pro_plan <> 'PRO_PLUS') OR (u.premium_until > now() AND NOT coalesce(u.pro_until > now(), FALSE)))
)
UPDATE listings
SET subscription_boost = TRUE, subscription_boosted_at = now()
FROM ranked
WHERE listings.id = ranked.id AND ranked.rn <= ranked.slots;

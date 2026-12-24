-- Archivage par le vendeur : statut 'archived' + statut d'origine, pour pouvoir restaurer l'annonce.
-- Une annonce archivée par la modération garde archived_from à NULL : son vendeur ne peut pas la remettre en ligne.
ALTER TABLE listings ADD COLUMN archived_from VARCHAR(20);

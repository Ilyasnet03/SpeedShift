-- Le prix d'une annonce devient facultatif : NULL = « Prix sur demande ». Aucune donnée n'est modifiée.
ALTER TABLE listings ALTER COLUMN price DROP NOT NULL;

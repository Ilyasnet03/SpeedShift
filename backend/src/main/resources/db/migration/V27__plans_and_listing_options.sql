-- Niveau de l'abonnement professionnel : PRO (30 annonces) ou PRO_PLUS (illimité).
ALTER TABLE users ADD COLUMN pro_plan VARCHAR(20) NOT NULL DEFAULT 'PRO';

-- Options payantes à l'unité sur une annonce.
ALTER TABLE listings ADD COLUMN bumped_at TIMESTAMP;
ALTER TABLE listings ADD COLUMN urgent_until TIMESTAMP WITH TIME ZONE;
ALTER TABLE listings ADD COLUMN showcase_until TIMESTAMP WITH TIME ZONE;

-- Dernier rapport mensuel envoyé à un compte Pro (format AAAA-MM), pour ne l'envoyer qu'une fois.
ALTER TABLE users ADD COLUMN pro_report_month VARCHAR(7);

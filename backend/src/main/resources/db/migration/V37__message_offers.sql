-- « Faire une offre » : une offre est un message qui porte un montant et un état.
ALTER TABLE messages ADD COLUMN offer_amount NUMERIC(12, 2);
ALTER TABLE messages ADD COLUMN offer_status VARCHAR(10);
ALTER TABLE messages ADD CONSTRAINT messages_offer_check CHECK (
    (offer_amount IS NULL AND offer_status IS NULL)
    OR (offer_amount > 0 AND offer_status IS NOT NULL AND offer_status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'REPLACED'))
);

-- Navigateurs qui ont accepté d'être prévenus des nouveaux messages (Web Push).
-- endpoint : adresse fournie par le navigateur ; p256dh et auth : clés servant à chiffrer le contenu pour lui seul.
CREATE TABLE push_subscriptions (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint VARCHAR(1000) NOT NULL UNIQUE,
    p256dh VARCHAR(100) NOT NULL,
    auth VARCHAR(40) NOT NULL,
    lang VARCHAR(2) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX push_subscriptions_user_idx ON push_subscriptions(user_id);

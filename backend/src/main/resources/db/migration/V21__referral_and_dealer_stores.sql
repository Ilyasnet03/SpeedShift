ALTER TABLE users ADD COLUMN referral_code VARCHAR(20);
ALTER TABLE users ADD COLUMN referred_by_id BIGINT;
ALTER TABLE users ADD COLUMN referral_rewarded BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN pro_until TIMESTAMP WITH TIME ZONE;
CREATE UNIQUE INDEX ux_users_referral_code ON users(referral_code);

CREATE TABLE dealer_stores (
    id BIGSERIAL PRIMARY KEY,
    owner_id BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    logo VARCHAR(1000),
    phone VARCHAR(50) NOT NULL,
    city VARCHAR(120) NOT NULL,
    address VARCHAR(255),
    description VARCHAR(2000)
);

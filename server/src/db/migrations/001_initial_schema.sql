-- Миграция 001: начальная схема Surprise Arena
-- Источник: Architecture-SurpriseArena-v1_0.md, раздел 4.1
-- Идемпотентная: безопасно запускать повторно (IF NOT EXISTS)

-- Расширение для UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

---------------------------------------------------
-- surprise_egg_profiles — центральная сущность игрока
---------------------------------------------------
CREATE TABLE IF NOT EXISTS surprise_egg_profiles (
    id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    platform_id           VARCHAR(128) NOT NULL,
    platform_type         VARCHAR(16) NOT NULL DEFAULT 'guest',
    display_name          VARCHAR(64) NOT NULL DEFAULT '',
    avatar_url            TEXT,
    weight                INTEGER NOT NULL DEFAULT 100,
    league                VARCHAR(16) NOT NULL DEFAULT 'growth',
    hide_until            TIMESTAMPTZ,
    hide_cooldown_until   TIMESTAMPTZ,
    shield_until          TIMESTAMPTZ,
    comeback_multiplier   REAL,
    comeback_wins_left    INTEGER,
    comeback_until        TIMESTAMPTZ,
    guest_id              UUID UNIQUE,
    premium_until         TIMESTAMPTZ,
    vip_until             TIMESTAMPTZ,
    rewarded_claims_today INTEGER NOT NULL DEFAULT 0,
    rewarded_reset_date   DATE NOT NULL DEFAULT CURRENT_DATE,
    last_active_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_platform
    ON surprise_egg_profiles (platform_type, platform_id);
CREATE INDEX IF NOT EXISTS idx_profiles_weight
    ON surprise_egg_profiles (weight);
CREATE INDEX IF NOT EXISTS idx_profiles_league_weight
    ON surprise_egg_profiles (league, weight DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_last_active
    ON surprise_egg_profiles (last_active_at);

---------------------------------------------------
-- surprise_ticket_wallets — билеты (lazy regen)
---------------------------------------------------
CREATE TABLE IF NOT EXISTS surprise_ticket_wallets (
    profile_id   UUID PRIMARY KEY REFERENCES surprise_egg_profiles(id) ON DELETE CASCADE,
    count        INTEGER NOT NULL DEFAULT 5,
    last_regen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

---------------------------------------------------
-- surprise_shard_wallets — осколки (hard currency)
---------------------------------------------------
CREATE TABLE IF NOT EXISTS surprise_shard_wallets (
    profile_id   UUID PRIMARY KEY REFERENCES surprise_egg_profiles(id) ON DELETE CASCADE,
    balance      INTEGER NOT NULL DEFAULT 0,
    total_earned BIGINT NOT NULL DEFAULT 0,
    total_spent  BIGINT NOT NULL DEFAULT 0
);

---------------------------------------------------
-- surprise_shard_transactions — журнал транзакций осколков
---------------------------------------------------
CREATE TABLE IF NOT EXISTS surprise_shard_transactions (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id  UUID NOT NULL REFERENCES surprise_egg_profiles(id) ON DELETE CASCADE,
    amount      INTEGER NOT NULL,
    reason      VARCHAR(32) NOT NULL,
    reference_id VARCHAR(128),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shard_tx_profile_created
    ON surprise_shard_transactions (profile_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_shard_tx_reference_id
    ON surprise_shard_transactions (reference_id)
    WHERE reference_id IS NOT NULL;

---------------------------------------------------
-- surprise_duel_sessions — записи боёв
---------------------------------------------------
CREATE TABLE IF NOT EXISTS surprise_duel_sessions (
    id                        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    attacker_id               UUID NOT NULL REFERENCES surprise_egg_profiles(id),
    defender_id               UUID REFERENCES surprise_egg_profiles(id),
    mode                      VARCHAR(16) NOT NULL,
    attacker_action           VARCHAR(8),
    defender_action           VARCHAR(8),
    outcome_type              VARCHAR(24) NOT NULL,
    attacker_snapshot_weight  INTEGER NOT NULL,
    defender_snapshot_weight  INTEGER NOT NULL,
    weight_delta_attacker     INTEGER NOT NULL DEFAULT 0,
    weight_delta_defender     INTEGER NOT NULL DEFAULT 0,
    is_break                  BOOLEAN NOT NULL DEFAULT FALSE,
    is_bot_defender           BOOLEAN NOT NULL DEFAULT FALSE,
    settled                   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_duel_attacker_created
    ON surprise_duel_sessions (attacker_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_duel_defender_created
    ON surprise_duel_sessions (defender_id, created_at DESC);

---------------------------------------------------
-- surprise_battle_log — журнал событий игрока (макс. 50)
---------------------------------------------------
CREATE TABLE IF NOT EXISTS surprise_battle_log (
    id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id    UUID NOT NULL REFERENCES surprise_egg_profiles(id) ON DELETE CASCADE,
    duel_id       UUID REFERENCES surprise_duel_sessions(id),
    entry_type    VARCHAR(24) NOT NULL,
    opponent_id   UUID,
    opponent_name VARCHAR(64),
    weight_delta  INTEGER,
    meta          JSONB,
    is_read       BOOLEAN NOT NULL DEFAULT FALSE,
    can_revenge   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_battle_log_profile_created
    ON surprise_battle_log (profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_battle_log_unread
    ON surprise_battle_log (profile_id)
    WHERE NOT is_read;

---------------------------------------------------
-- surprise_collection — коллекция фигурок
---------------------------------------------------
CREATE TABLE IF NOT EXISTS surprise_collection (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id   UUID NOT NULL REFERENCES surprise_egg_profiles(id) ON DELETE CASCADE,
    figurine_id  VARCHAR(32) NOT NULL,
    rarity       VARCHAR(16) NOT NULL,
    is_duplicate BOOLEAN NOT NULL DEFAULT FALSE,
    obtained_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_collection_profile
    ON surprise_collection (profile_id);

---------------------------------------------------
-- surprise_shop_transactions — покупки в магазине
---------------------------------------------------
CREATE TABLE IF NOT EXISTS surprise_shop_transactions (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id      UUID NOT NULL REFERENCES surprise_egg_profiles(id) ON DELETE CASCADE,
    platform_tx_id  VARCHAR(128) UNIQUE,
    sku_id          VARCHAR(64) NOT NULL,
    shards_granted  INTEGER NOT NULL DEFAULT 0,
    tickets_granted INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

---------------------------------------------------
-- surprise_hourly_prizes — ежечасные призы
---------------------------------------------------
CREATE TABLE IF NOT EXISTS surprise_hourly_prizes (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    hour_bucket VARCHAR(16) NOT NULL,
    profile_id  UUID NOT NULL REFERENCES surprise_egg_profiles(id) ON DELETE CASCADE,
    position    INTEGER NOT NULL,
    prize_type  VARCHAR(32) NOT NULL,
    prize_amount INTEGER NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_hourly_prize_bucket_profile
    ON surprise_hourly_prizes (hour_bucket, profile_id);

---------------------------------------------------
-- surprise_raid_cooldowns — перезарядка рейдов
---------------------------------------------------
CREATE TABLE IF NOT EXISTS surprise_raid_cooldowns (
    attacker_id  UUID NOT NULL REFERENCES surprise_egg_profiles(id) ON DELETE CASCADE,
    defender_id  UUID NOT NULL REFERENCES surprise_egg_profiles(id) ON DELETE CASCADE,
    last_raid_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (attacker_id, defender_id)
);

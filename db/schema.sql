-- Schéma de la base. Appliqué automatiquement au démarrage du serveur
-- (toutes les instructions sont idempotentes).

CREATE TABLE IF NOT EXISTS draws (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  budget      NUMERIC,
  admin_code  TEXT NOT NULL UNIQUE,
  public_code TEXT NOT NULL UNIQUE,
  status      TEXT NOT NULL DEFAULT 'draft',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Date à laquelle l'organisateur a rendu les résultats publics (NULL = secret).
ALTER TABLE draws ADD COLUMN IF NOT EXISTS revealed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS participants (
  id                      TEXT PRIMARY KEY,
  draw_id                 TEXT NOT NULL REFERENCES draws(id) ON DELETE CASCADE,
  name                    TEXT NOT NULL,
  photo_url               TEXT,
  assigned_participant_id TEXT,
  has_drawn               BOOLEAN NOT NULL DEFAULT FALSE,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Liste d'envies, visible par la personne qui doit offrir le cadeau.
ALTER TABLE participants ADD COLUMN IF NOT EXISTS wishlist TEXT;

-- Appareil qui a pioché pour ce participant (empreinte d'un cookie secret) et date du tirage.
ALTER TABLE participants ADD COLUMN IF NOT EXISTS device_hash TEXT;
ALTER TABLE participants ADD COLUMN IF NOT EXISTS drawn_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS participants_draw_id_idx ON participants(draw_id);
CREATE INDEX IF NOT EXISTS participants_device_hash_idx ON participants(device_hash);

-- Photos stockées en base : les hébergeurs gratuits effacent le disque à chaque redémarrage.
CREATE TABLE IF NOT EXISTS photos (
  id           TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  data         BYTEA NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Migration: instituciones (tanda BC, BC2)
-- Version: 066
-- Description:
--   El primer corte de «escuelas e institutos»: una institución, quiénes la
--   integran (coordinación o docente) y las invitaciones por link.
--     instituciones(id, nombre, creada_por, creada_el)
--     miembros_institucion(institucion_id, user_id, rol, se_sumo_el)
--     invitaciones_institucion(id, institucion_id, token_hash, creada_por, creada_el, vence_el, usada_el, usada_por)
--   El link de invitación se guarda SOLO como hash (sha256): la base nunca tiene
--   el token. Cada invitación sirve una vez y vence (vence_el).
--   Un docente integra una sola institución (índice único sobre user_id): es la
--   decisión conservadora del primer corte, y se levanta soltando el índice.
--
-- ES ADITIVA E IDEMPOTENTE. Tres tablas y sus índices; no toca ninguna existente.
--
-- LA VÁLVULA (dos): sin la 066 (lib/instituciones-server.ts, tieneLa066) no hay
-- consultas nuevas; y sin MAESTRIA_INSTITUCIONES=1 (lib/instituciones.ts) las
-- rutas dan 404 y no hay nada en la interfaz. Con cualquiera de las dos
-- apagada, la app funciona como antes.
--
-- Uso:
--   npx tsx scripts/run-migration-066.ts --env=staging

CREATE TABLE IF NOT EXISTS instituciones (
  id         SERIAL      PRIMARY KEY,
  nombre     TEXT        NOT NULL CHECK (char_length(nombre) BETWEEN 1 AND 120),
  creada_por TEXT        REFERENCES users(id) ON DELETE SET NULL,
  creada_el  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS miembros_institucion (
  institucion_id INTEGER     NOT NULL REFERENCES instituciones(id) ON DELETE CASCADE,
  user_id        TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rol            TEXT        NOT NULL CHECK (rol IN ('coordinacion', 'docente')),
  se_sumo_el     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (institucion_id, user_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_miembros_institucion_un_docente_una_institucion ON miembros_institucion(user_id);

CREATE TABLE IF NOT EXISTS invitaciones_institucion (
  id             SERIAL      PRIMARY KEY,
  institucion_id INTEGER     NOT NULL REFERENCES instituciones(id) ON DELETE CASCADE,
  token_hash     TEXT        NOT NULL UNIQUE,
  creada_por     TEXT        REFERENCES users(id) ON DELETE SET NULL,
  creada_el      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  vence_el       TIMESTAMPTZ NOT NULL,
  usada_el       TIMESTAMPTZ,
  usada_por      TEXT        REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_invitaciones_institucion_inst ON invitaciones_institucion(institucion_id);

-- Migration: los hitos de activación del docente y el gasto en anuncios (tanda AW, AW1 y AW2)
-- Version: 064
-- Description:
--   hitos_docente(user_id, hito, ocurrio_el, canal, ref, utm_source, utm_medium, utm_campaign)
--     Una fila por (persona, hito): registro, primera_materia, primer_alumno,
--     primera_tarea, primera_entrega, activado, primer_pago. La clave primaria
--     hace idempotente el marcado (INSERT ... ON CONFLICT DO NOTHING): el
--     primero que llega gana y la fecha no se mueve. Las UTM y el canal se
--     guardan en la fila `registro`.
--   gasto_anuncios(semana, canal, campana, monto_ars, cargado_por, cargado_el)
--     Lo que se gastó en anuncios cada semana (la carga el admin; la usa AW2
--     para el costo por registro, por docente activado y por pago).
--
-- ES ADITIVA E IDEMPOTENTE. Dos tablas y un índice nuevos; no toca ninguna existente.
--
-- LA VÁLVULA: sin la 064 (lib/hitos-server.ts, tieneLa064) no se marca ningún
-- hito y nada consulta estas tablas: la app anda como antes.
--
-- Uso:
--   npx tsx scripts/run-migration-064.ts --env=staging

CREATE TABLE IF NOT EXISTS hitos_docente (
  user_id      TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hito         TEXT        NOT NULL CHECK (hito IN ('registro', 'primera_materia', 'primer_alumno', 'primera_tarea', 'primera_entrega', 'activado', 'primer_pago')),
  ocurrio_el   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  canal        TEXT,
  ref          TEXT,
  utm_source   TEXT,
  utm_medium   TEXT,
  utm_campaign TEXT,
  -- Sólo en la fila `registro`: true si aceptó las cookies de Meta (cookie `maestria_cookies` = `si`).
  -- La API de conversiones no manda nada de quien no consintió.
  consentimiento_meta BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, hito)
);

-- Por si alguien corrió la 064 antes de que existiera la columna.
ALTER TABLE hitos_docente ADD COLUMN IF NOT EXISTS consentimiento_meta BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_hitos_docente_hito_fecha ON hitos_docente (hito, ocurrio_el);

CREATE TABLE IF NOT EXISTS gasto_anuncios (
  semana       DATE          NOT NULL,
  canal        TEXT          NOT NULL,
  campana      TEXT          NOT NULL DEFAULT '',
  monto_ars    NUMERIC(12,2) NOT NULL CHECK (monto_ars >= 0),
  cargado_por  TEXT,
  cargado_el   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  PRIMARY KEY (semana, canal, campana)
);

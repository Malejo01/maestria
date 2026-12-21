-- Migration: link personal por alumno invitado y «mismo nombre en el grupo» (BS0b)
-- Version: 075
-- Description:
--   links_personales        el link que la docente le copia a UN alumno invitado de su grupo (BS0b1): abrirlo en otro navegador
--                           firma la cookie del MISMO invitado. La base guarda solo el HASH del token (sha256), como
--                           invitaciones_institucion (066); el token se muestra una vez, al crearlo.
--     member_id             el miembro (classroom_members) al que reconoce. Si el miembro se borra, el link se va con él.
--     vence_el              vencimiento (30 días en lib/links-personales.ts).
--     revocado_el           la docente lo puede revocar; revocado no sirve.
--   duplicados_descartados  «Son dos personas» (BS0b2): la docente dijo que dos miembros con el mismo nombre NO son la misma
--                           persona; el aviso «entró de nuevo» no vuelve a salir para ese par.
--
-- ES ADITIVA E IDEMPOTENTE: dos tablas nuevas y sus índices. No toca datos existentes.
--
-- LA VÁLVULA: sin la 075 (lib/links-personales-server.ts, tieneLa075) no aparece «Copiar link para…», el link personal
-- no resuelve nada, y entrar con un nombre repetido funciona como hoy (sin pregunta ni aviso a la docente).
--
-- Uso:
--   npx tsx scripts/run-migration-075.ts --env=staging

CREATE TABLE IF NOT EXISTS links_personales (
  id          SERIAL PRIMARY KEY,
  member_id   INTEGER NOT NULL REFERENCES classroom_members(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL,
  creado_el   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  vence_el    TIMESTAMPTZ NOT NULL,
  revocado_el TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_links_personales_token ON links_personales (token_hash);

CREATE INDEX IF NOT EXISTS idx_links_personales_miembro ON links_personales (member_id, creado_el DESC);

CREATE TABLE IF NOT EXISTS duplicados_descartados (
  id           SERIAL PRIMARY KEY,
  classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  miembro_viejo INTEGER NOT NULL REFERENCES classroom_members(id) ON DELETE CASCADE,
  miembro_nuevo INTEGER NOT NULL REFERENCES classroom_members(id) ON DELETE CASCADE,
  creado_el    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (miembro_viejo, miembro_nuevo)
);

CREATE INDEX IF NOT EXISTS idx_duplicados_descartados_grupo ON duplicados_descartados (classroom_id)

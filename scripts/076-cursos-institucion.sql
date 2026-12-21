-- Migration: cursos del instituto (BZ1) y a quién apunta el consentimiento de «Compartir con tu profe»
-- Version: 076
-- Description:
--   cursos_institucion      un curso de UN docente del instituto sobre un programa asignado a su instituto (BZ0, docs/decisiones/bz0-institucional-2.md).
--     docente_id            quien lo creó. Si su cuenta se borra queda en NULL: ese curso no lo lee nadie y no se revive.
--     programa_compartido_id el programa (071) sobre el que los alumnos arman su materia personal.
--     token_hash            el HASH (sha256) del link multiuso del curso, como invitaciones_institucion (066); el token se muestra una vez.
--     vence_el              vencimiento del link (30 días en lib/cursos-institucion.ts). Hay un solo link vigente por construcción.
--     revocado_el           el link se revocó.
--     cerrado_el            el curso se cerró: nunca se reabre.
--   teacher_programs.curso_id  la materia personal del alumno que se sumó a un curso. Es el DESTINATARIO del consentimiento:
--                           NULL es el de siempre (BR3, el admin); un curso es la docente de ese curso y nadie más.
--                           La clave es ON DELETE RESTRICT (no SET NULL): con SET NULL, un curso borrado dejaría curso_id en NULL con
--                           compartir_con_profe en TRUE y el consentimiento pasaría solo al admin. La app no borra cursos: los cierra.
--   teacher_programs.consentimiento_version  la clave del texto que el alumno aceptó al compartir con el curso; al cambiar el texto se vuelve a pedir.
--
-- ES ADITIVA E IDEMPOTENTE: una tabla, dos columnas nullable y sus índices. No toca datos existentes.
--
-- LA VÁLVULA: sin la 076 (lib/cursos-institucion-server.ts, tieneLa076) no hay cursos y el consentimiento de BR3 se lee como hoy.
-- Sin MAESTRIA_INSTITUCIONES_CURSOS=1 (y MAESTRIA_INSTITUCIONES=1) las rutas de cursos dan 404.
--
-- Uso:
--   npx tsx scripts/run-migration-076.ts --env=staging

CREATE TABLE IF NOT EXISTS cursos_institucion (
  id                     SERIAL      PRIMARY KEY,
  institucion_id         INTEGER     NOT NULL REFERENCES instituciones(id) ON DELETE CASCADE,
  docente_id             TEXT        NULL REFERENCES users(id) ON DELETE SET NULL,
  programa_compartido_id INTEGER     NOT NULL REFERENCES programas_compartidos(id) ON DELETE CASCADE,
  nombre                 TEXT        NOT NULL CHECK (char_length(nombre) BETWEEN 1 AND 80),
  token_hash             TEXT        NULL,
  vence_el               TIMESTAMPTZ NULL,
  revocado_el            TIMESTAMPTZ NULL,
  cerrado_el             TIMESTAMPTZ NULL,
  creado_el              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (token_hash IS NULL OR vence_el IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cursos_institucion_token ON cursos_institucion (token_hash) WHERE token_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cursos_institucion_docente ON cursos_institucion (docente_id, institucion_id);

CREATE INDEX IF NOT EXISTS idx_cursos_institucion_institucion ON cursos_institucion (institucion_id);

ALTER TABLE teacher_programs ADD COLUMN IF NOT EXISTS curso_id INTEGER NULL REFERENCES cursos_institucion(id) ON DELETE RESTRICT;

ALTER TABLE teacher_programs ADD COLUMN IF NOT EXISTS consentimiento_version TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_teacher_programs_curso ON teacher_programs (curso_id) WHERE curso_id IS NOT NULL;

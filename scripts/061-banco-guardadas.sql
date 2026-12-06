-- Migration: Banco de preguntas guardadas por el docente (tanda AP, AP3)
-- Version: 061
-- Description:
--   «Guardar en mi banco»: una COPIA de la pregunta, por docente, para
--   reutilizarla sin generar. Editarla en el banco cambia sólo esta copia:
--   las tareas que ya usaron la pregunta guardan la suya y no se tocan.
--     banco_guardadas(teacher_id, huella) es único: guardar dos veces la misma
--     pregunta no la duplica. `huella` es la firma léxica de la pregunta
--     (lib/question-dedup.ts). Materia, tema y tipo se copian para filtrar.
--
-- ES ADITIVA E IDEMPOTENTE. Una tabla y un índice nuevos; no toca ninguna existente.
--
-- LA VÁLVULA: sin la 061 (lib/banco-guardadas-server.ts, tieneLa061) el botón
-- «Guardar en mi banco» no aparece y el banco funciona como hoy, derivado de
-- las tareas del docente.
--
-- Uso:
--   npx tsx scripts/run-migration-061.ts --env=staging

CREATE TABLE IF NOT EXISTS banco_guardadas (
  id              SERIAL      PRIMARY KEY,
  teacher_id      TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  huella          TEXT        NOT NULL,
  pregunta        JSONB       NOT NULL,
  tipo            TEXT        NOT NULL,
  materia_id      INTEGER     REFERENCES teacher_programs(id) ON DELETE SET NULL,
  materia         TEXT        NOT NULL DEFAULT '',
  tema            TEXT        NOT NULL DEFAULT '',
  origen_quiz_id  INTEGER     REFERENCES teacher_quizzes(id) ON DELETE SET NULL,
  creada_el       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizada_el  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (teacher_id, huella)
);

CREATE INDEX IF NOT EXISTS idx_banco_guardadas_docente ON banco_guardadas (teacher_id, creada_el DESC);

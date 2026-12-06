-- Migration: Seguimiento en vivo de lo que rinde cada alumno (tanda AO, AO1)
-- Version: 060
-- Description:
--   Mientras un alumno rinde una tarea o un diagnóstico, su navegador manda un
--   latido liviano al abrir cada pregunta y al responderla. Esta tabla guarda,
--   por (alumno, tarea o diagnóstico, intento, pregunta), la respuesta en curso,
--   si ya respondió y desde cuándo tiene la pregunta abierta. Con eso el docente
--   ve la fila «1 2 3 …» de cada alumno en la pantalla de la tarea.
--     progreso_en_vivo(user_id, assignment_id, intento_clave, question_id)
--     intento_clave = número del intento en curso (intentos guardados + 1),
--                     igual que en respuestas_reveladas (057).
--
-- ES ADITIVA E IDEMPOTENTE. Una tabla y un índice nuevos; no toca ninguna existente.
--
-- LA VÁLVULA: sin la 060 (lib/en-vivo-server.ts, tieneLa060) el alumno no manda
-- nada y todo funciona como antes; la vista en vivo usa sólo la 057 (tareas) y
-- no muestra el diagnóstico en curso ni qué pregunta tiene abierta.
--
-- Uso:
--   npx tsx scripts/run-migration-060.ts --env=staging

CREATE TABLE IF NOT EXISTS progreso_en_vivo (
  user_id        TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assignment_id  INTEGER     NOT NULL REFERENCES classroom_assignments(id) ON DELETE CASCADE,
  intento_clave  INTEGER     NOT NULL,
  question_id    TEXT        NOT NULL,
  respuesta      JSONB,
  respondida     BOOLEAN     NOT NULL DEFAULT FALSE,
  abierta_desde  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizada_el TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, assignment_id, intento_clave, question_id)
);

CREATE INDEX IF NOT EXISTS idx_progreso_en_vivo_tarea ON progreso_en_vivo (assignment_id);

-- La vista en vivo lee respuestas_reveladas (057) por tarea.
CREATE INDEX IF NOT EXISTS idx_respuestas_reveladas_tarea ON respuestas_reveladas (assignment_id);

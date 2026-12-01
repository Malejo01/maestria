-- Migration: La corrección de una pregunta de tarea se fija la primera vez (tanda AL, AL0)
-- Version: 057
-- Description:
--   Cuando un alumno responde una pregunta de una tarea, el servidor le devuelve
--   la respuesta correcta. Sin esta tabla, nada impedía probar otra opción y
--   quedarse con la que acierta. Ahora la PRIMERA selección de cada pregunta, en
--   cada intento, queda fijada: una segunda devuelve la misma corrección, y
--   save-result corrige con la selección fijada, no con la que mande el cliente.
--     respuestas_reveladas(user_id, assignment_id, question_id, intento_clave)
--     intento_clave = número del intento en curso (intentos guardados + 1)
--
-- ES ADITIVA E IDEMPOTENTE. Una tabla nueva; no toca ninguna existente.
--
-- LA VÁLVULA: sin la 057 (lib/respuestas-reveladas-server.ts, tieneLa057)
-- /corregir funciona como antes de esta migración, sin fijar nada.
--
-- Uso:
--   npx tsx scripts/run-migration-057.ts --env=staging

CREATE TABLE IF NOT EXISTS respuestas_reveladas (
  user_id       TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assignment_id INTEGER     NOT NULL REFERENCES classroom_assignments(id) ON DELETE CASCADE,
  question_id   TEXT        NOT NULL,
  intento_clave INTEGER     NOT NULL,
  seleccion     JSONB       NOT NULL,
  is_correct    BOOLEAN,
  veredicto     TEXT,
  creado_el     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, assignment_id, question_id, intento_clave)
);

-- Migration: «Pedir una pista» en las tareas (tanda AS, AS3)
-- Version: 063
-- Description:
--   En una tarea el alumno puede pedir UNA pista por pregunta, antes de
--   responder, y no le baja la nota. Esta tabla registra quién la pidió,
--   en qué tarea, en qué intento y en qué pregunta:
--     pistas_en_tareas(user_id, assignment_id, intento_clave, question_id, pedida_el)
--     intento_clave = número del intento en curso (intentos guardados + 1),
--                     igual que en progreso_en_vivo (060).
--   La clave primaria es la que garantiza el tope de una pista por pregunta e
--   intento: el servidor inserta ANTES de pensar la pista, y si la fila ya
--   existe, no hay segunda. El docente ve la marca «pidió pista» en el
--   seguimiento en vivo y, después, en la ficha del alumno.
--
-- ES ADITIVA E IDEMPOTENTE. Una tabla y un índice nuevos; no toca ninguna existente.
--
-- LA VÁLVULA: sin la 063 (lib/pistas-en-tareas-server.ts, tieneLa063) en las
-- tareas no hay botón de pista ni la ruta la da, y el seguimiento en vivo no
-- muestra marcas: todo funciona como antes.
--
-- Uso:
--   npx tsx scripts/run-migration-063.ts --env=staging

CREATE TABLE IF NOT EXISTS pistas_en_tareas (
  user_id        TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assignment_id  INTEGER     NOT NULL REFERENCES classroom_assignments(id) ON DELETE CASCADE,
  intento_clave  INTEGER     NOT NULL,
  question_id    TEXT        NOT NULL,
  pedida_el      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, assignment_id, intento_clave, question_id)
);

CREATE INDEX IF NOT EXISTS idx_pistas_en_tareas_tarea ON pistas_en_tareas (assignment_id);

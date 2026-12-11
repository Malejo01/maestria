-- Migration: el motivo de la corrección de la IA se guarda (tanda BO, BO3)
-- Version: 070
-- Description:
--   respuestas_reveladas.feedback: lo que la IA le dijo al alumno al corregir una respuesta corta. Hasta acá sólo se
--   guardaba si acertó (is_correct) y el veredicto firmado; el motivo se mostraba y se perdía. La docente que revisa
--   una respuesta corta (BO3, /teacher/correcciones/cortas) necesita ver qué dijo la IA y por qué.
--   Lo escribe el servidor en /corregir y lo lee save-result para dejarlo junto a la respuesta (answer_payload.correccionIa).
--
-- ES ADITIVA E IDEMPOTENTE. Una columna nullable nueva; no toca datos ni columnas existentes.
--
-- LA VÁLVULA: sin la 070 (lib/respuestas-reveladas-server.ts, tieneLa070) todo anda como antes: el motivo no se guarda
-- y la pantalla de revisión dice «El motivo no quedó guardado». Sin la 057 tampoco hay tabla y pasa lo mismo.
--
-- Uso:
--   npx tsx scripts/run-migration-070.ts --env=staging

ALTER TABLE respuestas_reveladas ADD COLUMN IF NOT EXISTS feedback TEXT

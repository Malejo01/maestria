-- Migration: el intento sabe de qué materia de «Me preparo solo» es (tanda BJ, BJ7)
-- Version: 068
-- Description:
--   quiz_attempts.materia_personal_id: la materia personal (teacher_programs.personal = TRUE)
--   a la que pertenece el intento. La escribe /api/quiz/save-result sólo cuando la materia es
--   personal y del mismo alumno. Con eso el historial sabe, sin adivinar por el nombre, qué
--   intentos no llevan nota (una práctica libre o una tarea con el mismo nombre la conservan,
--   y renombrar la materia, LS24, no rompe nada).
--
-- ES ADITIVA E IDEMPOTENTE. Una columna nueva, nullable; no toca nada existente.
-- No rellena los intentos anteriores: siguen como estaban (con el criterio por nombre de respaldo
-- sólo si la columna no existe).
--
-- LA VÁLVULA: sin la 068, save-result guarda como siempre (sin el id) y /api/quiz/history marca los
-- intentos de «Me preparo solo» por el nombre de la materia (sin tarea ni grupo), como antes de la 068.
--
-- Uso:
--   npx tsx scripts/run-migration-068.ts --env=staging

ALTER TABLE quiz_attempts ADD COLUMN IF NOT EXISTS materia_personal_id INTEGER NULL REFERENCES teacher_programs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_materia_personal ON quiz_attempts (materia_personal_id) WHERE materia_personal_id IS NOT NULL

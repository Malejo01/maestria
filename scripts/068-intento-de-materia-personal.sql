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
-- Rellena una sola vez los intentos anteriores con el criterio que se usaba hasta ahora (mismo alumno, materia
-- personal con el mismo nombre, sin tarea ni grupo), para que no vuelvan a mostrar nota. Una práctica libre vieja
-- con el mismo nombre que una materia personal queda marcada como de esa materia (era así antes de la 068).
-- Idempotente: sólo toca filas con la columna en NULL.
--
-- LA VÁLVULA: sin la 068, save-result guarda como siempre (sin el id) y /api/quiz/history marca los
-- intentos de «Me preparo solo» por el nombre de la materia (sin tarea ni grupo), como antes de la 068.
--
-- Uso:
--   npx tsx scripts/run-migration-068.ts --env=staging

ALTER TABLE quiz_attempts ADD COLUMN IF NOT EXISTS materia_personal_id INTEGER NULL REFERENCES teacher_programs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_materia_personal ON quiz_attempts (materia_personal_id) WHERE materia_personal_id IS NOT NULL;

UPDATE quiz_attempts a SET materia_personal_id = p.id
FROM teacher_programs p
WHERE a.materia_personal_id IS NULL
  AND a.assignment_id IS NULL
  AND a.classroom_id IS NULL
  AND p.user_id = a.user_id
  AND p.personal = TRUE
  AND p.subject_name = a.subject;

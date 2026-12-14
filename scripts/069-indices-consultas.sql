-- Migration: índices de las consultas lentas (tanda BL, BL5)
-- Version: 069
-- Description:
--   idx_quiz_attempts_user_completed: quiz_attempts (user_id, completed_at DESC). /api/quiz/history y la ficha
--   del alumno piden «los últimos N intentos de este alumno» (WHERE user_id = ... ORDER BY completed_at DESC LIMIT N).
--   Con el índice de sólo user_id (idx_quiz_attempts_user) hay que traer y ordenar TODOS los intentos del alumno;
--   con éste se leen los N primeros ya en orden. El de sólo user_id queda (lo usan otras consultas).
--
-- ES ADITIVA E IDEMPOTENTE. Sólo un índice nuevo; no toca datos ni columnas.
-- Es un CREATE INDEX común (no CONCURRENTLY): el runner manda cada sentencia por el driver HTTP de Neon, y un
-- CONCURRENTLY que falle a la mitad deja un índice INVALID que un IF NOT EXISTS posterior no arregla. quiz_attempts
-- es chica (miles de filas): el bloqueo de escritura dura milisegundos.
--
-- LA VÁLVULA: sin la 069 todo anda igual (sólo sin el índice nuevo).
--
-- Uso:
--   npx tsx scripts/run-migration-069.ts --env=staging

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_completed ON quiz_attempts (user_id, completed_at DESC)

-- Migration: Primero revisar, después guardar (tanda AM, AM5)
-- Version: 058
-- Description:
--   Un cuestionario recién generado se guarda como BORRADOR apenas llega la
--   primera pregunta, para que no se pierda nada si se cierra la pestaña. Un
--   borrador no se puede asignar, compartir ni duplicar, y ningún alumno lo ve.
--   «Listo: guardar» (PATCH /api/teacher/quizzes/[id] con borrador = false) lo
--   pasa a listo.
--     teacher_quizzes.borrador BOOLEAN NOT NULL DEFAULT FALSE
--
-- ES ADITIVA E IDEMPOTENTE. Una columna con valor por defecto: todo lo que ya
-- existe queda en FALSE (listo). El código viejo ignora la columna.
--
-- LA VÁLVULA: sin la 058 (lib/borrador-docente-server.ts, tieneLa058) guardar
-- crea el cuestionario normal, como antes de esta migración.
--
-- Uso:
--   npx tsx scripts/run-migration-058.ts --env=staging

ALTER TABLE teacher_quizzes ADD COLUMN IF NOT EXISTS borrador BOOLEAN NOT NULL DEFAULT FALSE;

-- Migración 059 · Tanda AM · AM12: se retira `topic_mastery`.
--
-- Por qué: sólo guardaba los intentos aprobados, `mastered_at` nunca se
-- escribió (0 filas en producción) y `attempts_count` contaba aprobados.
-- Desde AM12 el «Dominio por tema» del alumno se deriva de `quiz_attempts`
-- (app/api/quiz/history) y nada lee ni escribe esta tabla.
--
-- ORDEN EN PRODUCCIÓN: DESPUÉS del deploy que trae AM12. El código viejo
-- todavía la lee; correrla antes deja «Mi progreso» en 500.
--
-- El runner (scripts/run-migration-059.ts) guarda antes una copia de todas las
-- filas en scripts/backups/ (ignorado por git). Válvula: IF EXISTS.

DROP TABLE IF EXISTS topic_mastery;

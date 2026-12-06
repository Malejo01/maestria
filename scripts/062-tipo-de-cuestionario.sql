-- Migration: Variante del cuestionario de un diagnóstico (tanda AQ, AQ5)
-- Version: 062
-- Description:
--   Hasta hoy «diagnóstico o práctica» se leía del título del cuestionario
--   («Diagnóstico · …» vs. un título propio). `teacher_quizzes.variante` lo guarda:
--   'diagnostico' | 'practica'. (`tipo` ya existe y vale 'diagnostico' para ambos.)
--   Se rellena acá mismo con la regla del título de siempre, sólo en los
--   cuestionarios de un diagnóstico (diagnostico_id no nulo).
--
-- ES ADITIVA E IDEMPOTENTE. Una columna nullable; el UPDATE sólo toca filas con variante NULL.
--
-- LA VÁLVULA: sin la 062 (lib/diagnostico-server.ts, tieneLa062) el código lee
-- `to_jsonb(q) ->> 'variante'` (NULL si no hay columna) y cae a la regla del
-- título (lib/diagnostico-alumnos.ts, tipoPorTitulo). Todo anda como antes.
--
-- Uso:
--   npx tsx scripts/run-migration-062.ts --env=staging

ALTER TABLE teacher_quizzes ADD COLUMN IF NOT EXISTS variante TEXT;

UPDATE teacher_quizzes
SET variante = CASE WHEN btrim(title, E' \t\r\n') = '' OR title ~* '^[[:space:]]*diagn[oOóÓ]stico' THEN 'diagnostico' ELSE 'practica' END
WHERE diagnostico_id IS NOT NULL AND variante IS NULL;

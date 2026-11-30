-- Migration: Los temas que el docente abre a la práctica del grupo (tanda AK, AK1)
-- Version: 056
-- Description:
--   El docente elige, entre los temas del programa de su grupo, cuáles quedan
--   abiertos para que los alumnos practiquen (sin nota, las veces que quieran).
--     classrooms.practica_temas  JSONB, lista de ids de tema del programa
--                                NULL = todo el temario (como antes de la 056)
--
-- ES ADITIVA E IDEMPOTENTE. Una columna NULL, sin DEFAULT: ningún grupo que ya
-- existe cambia. Se puede correr dos veces.
--
-- LA VÁLVULA: sin la 056 (lib/practica-temas-server.ts, tieneLa056) el
-- temario de la práctica es el programa entero, el selector del docente no
-- aparece y ninguna consulta nombra la columna fuera de to_jsonb(c): la app
-- funciona como antes.
--
-- QUIÉN ESCRIBE: PATCH /api/teacher/classrooms/[id]/practica-temas (el dueño
-- del grupo; los ids se validan contra el programa del grupo).
--
-- Uso:
--   npx tsx scripts/run-migration-056.ts --env=staging
--   npx tsx scripts/run-migration-056.ts            (producción: la corre Mauro)

ALTER TABLE classrooms ADD COLUMN IF NOT EXISTS practica_temas JSONB;

COMMENT ON COLUMN classrooms.practica_temas IS 'AK1: ids de los temas del programa abiertos a la práctica del grupo. NULL = todo el temario.';

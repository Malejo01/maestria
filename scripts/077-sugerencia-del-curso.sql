-- Migration: la docente del curso sugiere temas para practicar (CI3)
-- Version: 077
-- Description:
--   cursos_institucion.sugerencia   JSONB: { "temas": [ { "id": "...", "nombre": "..." } ] }, hasta 3 temas del programa del curso.
--                                   Los nombres los pone el servidor a partir del temario (la docente manda solo ids). NULL: no hay sugerencia.
--   cursos_institucion.sugerida_el  cuándo la sugirió. Vence a los 7 días (constante en lib/cursos-institucion.ts): el vencimiento se calcula al leer, no se guarda.
--
-- Va de la docente al curso: la sugerencia no lleva ningún dato de alumnos y no se escribe nada en sus materias.
--
-- ES ADITIVA E IDEMPOTENTE: dos columnas nullable en una tabla que ya existe. No toca datos existentes.
--
-- LA VÁLVULA: sin la 077 (lib/valvulas-institucion.ts, tieneLa077) la sugerencia no existe: la ruta de la docente da 404 y la alumna no ve el bloque.
--
-- Uso:
--   npx tsx scripts/run-migration-077.ts --env=staging

ALTER TABLE cursos_institucion
  ADD COLUMN IF NOT EXISTS sugerencia JSONB NULL,
  ADD COLUMN IF NOT EXISTS sugerida_el TIMESTAMPTZ NULL;

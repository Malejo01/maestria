-- Migration: portal del instituto (loop del 19/12, BV1)
-- Version: 074
-- Description:
--   El portal público de un instituto, /i/<slug>: la persona entra sin cuenta, recorre carreras → años → materias
--   (los programas compartidos publicados y asignados al instituto) y practica como en «Me preparo solo».
--     instituciones.slug           el pedazo del link (/i/<slug>); único cuando no es nulo. Lo elige Mauro en /admin.
--     instituciones.descripcion    el texto corto de la portada.
--     instituciones.portal_activo  la llave por instituto (apagada por defecto). La prende Mauro en /admin/instituciones.
--     instituciones.carreras       solo el ORDEN en que se muestran las carreras (lista de nombres). Una carrera de un
--                                  programa asignado que no está en la lista va al final, por orden alfabético.
--     programas_compartidos.institucion_id  a qué instituto está asignado un programa (NULL: a ninguno).
--   Que una materia de «Me preparo solo» es «del portal» NO se guarda: se calcula por
--   teacher_programs.programa_compartido_id → programas_compartidos.institucion_id → instituciones.portal_activo.
--
-- ES ADITIVA E IDEMPOTENTE: columnas nuevas con valor por defecto o nullable, y dos índices. No toca datos.
--
-- LA VÁLVULA (dos llaves): sin MAESTRIA_PORTAL_INSTITUCION=1, o con portal_activo en falso, /i/<slug> es la 404 de
-- siempre y nada cambia. Sin la 074 (42703) las lecturas del portal devuelven «no hay» (lib/portal-institucion-server.ts).
--
-- Uso:
--   npx tsx scripts/run-migration-074.ts --env=staging

ALTER TABLE instituciones ADD COLUMN IF NOT EXISTS slug TEXT NULL;

ALTER TABLE instituciones ADD COLUMN IF NOT EXISTS descripcion TEXT NOT NULL DEFAULT '';

ALTER TABLE instituciones ADD COLUMN IF NOT EXISTS portal_activo BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE instituciones ADD COLUMN IF NOT EXISTS carreras JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS uq_instituciones_slug ON instituciones (slug) WHERE slug IS NOT NULL;

ALTER TABLE programas_compartidos ADD COLUMN IF NOT EXISTS institucion_id INTEGER NULL REFERENCES instituciones(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_programas_compartidos_institucion ON programas_compartidos (institucion_id) WHERE institucion_id IS NOT NULL

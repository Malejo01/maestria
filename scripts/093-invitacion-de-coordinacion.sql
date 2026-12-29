-- Migration: el link de invitacion de coordinacion (L57, C681)
-- Version: 093
-- Description:
--   invitaciones_institucion.rol  Como entra quien acepta el link: 'docente' (lo de siempre) o 'coordinacion'.
--   idx_miembros_institucion_una_coordinacion  Una sola coordinacion por instituto, tambien con dos aceptaciones a la vez.
--
-- Aditiva e idempotente: se puede volver a correr. Si algun instituto ya tuviera dos coordinaciones, el runner frena antes.
--
-- LA VALVULA: sin la 093, lib/invitacion-de-coordinacion-server.ts (42703) no ofrece el link y aceptar entra como docente.
--
-- COMO VOLVER ATRAS (no se ejecuta, es la receta, y no se corre sin el OK de Mauro). Antes hay que borrar las invitaciones de
-- coordinacion sin usar, o quedarian como de docente:
--   DELETE FROM invitaciones_institucion WHERE rol = 'coordinacion' AND usada_el IS NULL
--   DROP INDEX idx_miembros_institucion_una_coordinacion
--   ALTER TABLE invitaciones_institucion DROP COLUMN rol
--   DELETE FROM schema_migrations WHERE version = '093'

ALTER TABLE invitaciones_institucion ADD COLUMN IF NOT EXISTS rol TEXT NOT NULL DEFAULT 'docente' CHECK (rol IN ('docente', 'coordinacion'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_miembros_institucion_una_coordinacion ON miembros_institucion (institucion_id) WHERE rol = 'coordinacion';

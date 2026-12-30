-- Migration: el rotulo de las invitaciones de docente (L62-6)
-- Version: 094
-- Description:
--   invitaciones_institucion.para_quien  Texto libre y opcional («¿Para quien es?»). Lo ven solo el admin y la coordinacion.
--
-- Aditiva e idempotente: se puede volver a correr.
--
-- LA VALVULA: sin la 094, lib/rotulo-de-invitacion-server.ts (42703) no ofrece el campo ni muestra rotulos.
--
-- COMO VOLVER ATRAS (no se ejecuta, es la receta, y no se corre sin el OK de Mauro):
--   ALTER TABLE invitaciones_institucion DROP COLUMN para_quien
--   DELETE FROM schema_migrations WHERE version = '094'

ALTER TABLE invitaciones_institucion ADD COLUMN IF NOT EXISTS para_quien TEXT NULL CHECK (char_length(para_quien) <= 80);

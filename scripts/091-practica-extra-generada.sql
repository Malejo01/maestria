-- Migration: practica extra, una reserva, una generacion (C612)
-- Version: 091
-- Description:
--   practicas_extra.generada_el   Cuando se pidieron las preguntas de esa reserva. NULL en las que todavia no se armaron y en las
--                                 anteriores a la migracion.
--
-- Aditiva e idempotente: se puede volver a correr. No rellena filas viejas.
--
-- LA VALVULA: sin la 091, lib/practica-extra-server.ts (42703) sigue como antes.
--
-- COMO VOLVER ATRAS (no se ejecuta, es la receta, y no se corre sin el OK de Mauro):
--   ALTER TABLE practicas_extra DROP COLUMN generada_el

ALTER TABLE practicas_extra ADD COLUMN IF NOT EXISTS generada_el TIMESTAMPTZ NULL;

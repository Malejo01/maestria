-- Migration: más tipos de mail al docente (tanda AY)
-- Version: 065
-- Description:
--   El CHECK de `mails_enviados.tipo` (054) lista cinco tipos. Esta migración lo
--   amplía con los de la tanda AY y el de BA1:
--     resumen_lunes        (AY1) el resumen de los lunes
--     invitado_sin_entrar  (AY2) los alumnos que no entraron
--     examen_cerca         (AY3) alumnos que rinden en 7 o 2 días
--     alerta_gasto         (BA1) aviso a admins; no tiene preferencia de docente
--
-- Se borra y se vuelve a crear el CHECK por su nombre (el que le puso Postgres al
-- crear la tabla en la 054): es idempotente, y no toca ninguna fila.
--
-- LA VÁLVULA: lib/email/tipos-server.ts mira la definición del CHECK; mientras no
-- acepte un tipo nuevo, ese tipo no se manda (la puerta lo omite como `sin_migracion`).
--
-- Uso:
--   npx tsx scripts/run-migration-065.ts --env=staging

ALTER TABLE mails_enviados DROP CONSTRAINT IF EXISTS mails_enviados_tipo_check;

ALTER TABLE mails_enviados ADD CONSTRAINT mails_enviados_tipo_check CHECK (
  tipo IN ('bienvenida_1', 'bienvenida_2', 'bienvenida_3', 'practico', 'semanal', 'resumen_lunes', 'invitado_sin_entrar', 'examen_cerca', 'alerta_gasto')
);

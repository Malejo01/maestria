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
-- SIN HUECO: el CHECK nuevo se agrega con otro nombre y NOT VALID (ya rige para
-- las filas nuevas), recién después se borra el viejo y se valida el nuevo
-- (las filas de siempre cumplen: el nuevo lista un superconjunto). En ningún
-- momento hay una tabla sin CHECK. IDEMPOTENTE: si el nuevo ya está validado,
-- run-migration-065.ts no hace nada; si una corrida se cortó a la mitad, la
-- primera sentencia limpia lo que quedó y vuelve a empezar.
--
-- LA VÁLVULA: lib/email/tipos-server.ts mira los CHECK de la columna `tipo`;
-- mientras no acepten un tipo nuevo, ese tipo no se manda (la puerta lo omite como `sin_migracion`).
--
-- Uso:
--   npx tsx scripts/run-migration-065.ts --env=staging

ALTER TABLE mails_enviados DROP CONSTRAINT IF EXISTS mails_enviados_tipo_check_ay;

ALTER TABLE mails_enviados ADD CONSTRAINT mails_enviados_tipo_check_ay CHECK (
  tipo IN ('bienvenida_1', 'bienvenida_2', 'bienvenida_3', 'practico', 'semanal', 'resumen_lunes', 'invitado_sin_entrar', 'examen_cerca', 'alerta_gasto')
) NOT VALID;

ALTER TABLE mails_enviados DROP CONSTRAINT IF EXISTS mails_enviados_tipo_check;

ALTER TABLE mails_enviados VALIDATE CONSTRAINT mails_enviados_tipo_check_ay;

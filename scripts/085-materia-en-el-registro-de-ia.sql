-- Migration: la materia en el registro de uso de la IA (L48-5, J2) y el tipo de mail 'aviso_plan' (L48-7, J4)
-- Version: 085
-- Description:
--   ai_usage_log.teacher_program_id   La materia para la que genero la docente (generar, rehacer, corregir). NULL en lo demas y en
--                                     todo lo anterior. Con ella, lo generado para un curso del instituto no consume el tope del
--                                     plan gratis mientras dure el piloto. Si la materia se borra, queda NULL y la fila sigue
--                                     contando como gasto.
--   mails_enviados.tipo               el CHECK suma 'aviso_plan' (el aviso del 28/2 de que los cursos del instituto pasan a contar
--                                     en el plan). La lista es la de la 083 mas ese.
--
-- Aditiva e idempotente: se puede volver a correr. No rellena filas viejas.
-- El CHECK se cambia en UNA sentencia (borra y agrega juntos, sin hueco) y con el mismo nombre que dejo la 083, asi que correr la
-- 083 despues no lo vuelve a achicar.
--
-- LA VALVULA: sin la 085, lib/ai-usage.ts reintenta el INSERT sin la columna (42703) y lib/planes-server.ts cuenta como antes.
-- El mail: lib/email/enviar-server.ts toma el 23514 como 'sin_migracion', no manda y el cron reintenta.
--
-- COMO VOLVER ATRAS (no se ejecuta, es la receta, y no se corre sin el OK de Mauro):
--   ALTER TABLE ai_usage_log DROP COLUMN teacher_program_id
--   (el CHECK ampliado de mails_enviados puede quedar: lista un superconjunto)

ALTER TABLE ai_usage_log ADD COLUMN IF NOT EXISTS teacher_program_id INTEGER REFERENCES teacher_programs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_ai_usage_log_materia ON ai_usage_log (teacher_program_id) WHERE teacher_program_id IS NOT NULL;

ALTER TABLE mails_enviados
  DROP CONSTRAINT IF EXISTS mails_enviados_tipo_check_cm,
  DROP CONSTRAINT IF EXISTS mails_enviados_tipo_check_ay,
  DROP CONSTRAINT IF EXISTS mails_enviados_tipo_check,
  ADD CONSTRAINT mails_enviados_tipo_check_cm CHECK (
    tipo IN ('bienvenida_1', 'bienvenida_2', 'bienvenida_3', 'practico', 'semanal', 'resumen_lunes', 'invitado_sin_entrar', 'examen_cerca', 'alerta_gasto', 'materia_publicada', 'aviso_plan')
  ) NOT VALID;

ALTER TABLE mails_enviados VALIDATE CONSTRAINT mails_enviados_tipo_check_cm;

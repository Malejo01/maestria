-- Migration: el consumo de IA se conserva cuando se borra la cuenta (EQE4, decision H6)
-- Version: 087
-- Description:
--   ai_usage_log.user_id        admite NULL y pasa de ON DELETE CASCADE a ON DELETE SET NULL: lo gastado sigue sumando en el tope del dia.
--   ai_usage_log.cuenta_borrada una marca (HMAC del email con el secreto del servidor), solo en las filas de los ultimos 31 dias. Si la
--                               persona vuelve, esas filas pasan a su cuenta nueva y los cupos siguen donde estaban.
--   practicas_extra             lo mismo: user_id admite NULL y cuenta_borrada marca las de los ultimos 31 dias (las demas se borran).
--   cuentas_borradas            solo de quien ya habia usado la prueba o el basico del mes de una materia del instituto: la marca, las
--                               fechas de la prueba y esos usos ({programa_compartido_id, tipo, creado_el}, de los ultimos 31 dias).
--                               La prueba se borra cuando vuelve; los usos, a los 31 dias.
--
-- Ninguna guarda el nombre, el email ni el id de la persona. No cambia ninguna fila. Se puede volver a correr.
--
-- LA VALVULA: sin la 087 la app borra el consumo con la cuenta, como hasta ahora.
--
-- EL ORDEN: primero se publica el codigo y despues se corre la 087. Al reves, quien borre su cuenta en el medio deja el consumo sin marca
-- y al volver recupera los cupos.
--
-- LA CLAVE FORANEA conserva el nombre que le dio la 015 (la 016 renombro la tabla, no la clave): se sacan los dos nombres. Si quedara la
-- vieja, su CASCADE seguiria borrando las filas.
--
-- COMO VOLVER ATRAS (no se ejecuta, es la receta, y no se corre sin el OK de Mauro; pierde el consumo ya conservado):
--   DELETE FROM ai_usage_log WHERE user_id IS NULL
--   ALTER TABLE ai_usage_log DROP CONSTRAINT ai_usage_log_user_id_fkey, DROP COLUMN cuenta_borrada, ALTER COLUMN user_id SET NOT NULL,
--     ADD CONSTRAINT ai_usage_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
--   DROP TABLE cuentas_borradas
--   DELETE FROM practicas_extra WHERE user_id IS NULL, y lo mismo con su clave y su columna

ALTER TABLE ai_usage_log ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE ai_usage_log
  DROP CONSTRAINT IF EXISTS ai_generation_log_user_id_fkey,
  DROP CONSTRAINT IF EXISTS ai_usage_log_user_id_fkey,
  ADD CONSTRAINT ai_usage_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE ai_usage_log ADD COLUMN IF NOT EXISTS cuenta_borrada TEXT NULL;

ALTER TABLE practicas_extra ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE practicas_extra
  DROP CONSTRAINT IF EXISTS practicas_extra_user_id_fkey,
  ADD CONSTRAINT practicas_extra_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE practicas_extra ADD COLUMN IF NOT EXISTS cuenta_borrada TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_practicas_extra_cuenta_borrada ON practicas_extra (cuenta_borrada) WHERE cuenta_borrada IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ai_usage_log_cuenta_borrada ON ai_usage_log (cuenta_borrada) WHERE cuenta_borrada IS NOT NULL;

-- Va ultima a proposito: la app conserva el consumo recien cuando existe esta tabla, o sea con todo lo de arriba ya hecho.
CREATE TABLE IF NOT EXISTS cuentas_borradas (
  marca              TEXT        PRIMARY KEY,
  prueba_iniciada_el TIMESTAMPTZ NULL,
  prueba_vence_el    TIMESTAMPTZ NULL,
  usos_del_basico    JSONB       NOT NULL DEFAULT '[]'::jsonb,
  borrada_el         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

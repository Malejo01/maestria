-- Migration: el consumo de IA se conserva cuando se borra la cuenta (EQE4, decision H6)
-- Version: 087
-- Description:
--   ai_usage_log.user_id        admite NULL y pasa de ON DELETE CASCADE a ON DELETE SET NULL: lo gastado sigue sumando en el tope del dia.
--   ai_usage_log.cuenta_borrada una marca (HMAC del email con el secreto del servidor), solo en las filas de los ultimos 31 dias. Si la
--                               persona vuelve, esas filas pasan a su cuenta nueva y los cupos siguen donde estaban.
--   cuentas_borradas            solo de quien ya habia usado la prueba: la marca y las fechas de la prueba. Se borra cuando vuelve.
--
-- Ninguna guarda el nombre, el email ni el id de la persona. No cambia ninguna fila. Se puede volver a correr.
--
-- LA VALVULA: sin la 087 la app borra el consumo con la cuenta, como hasta ahora.
--
-- LA CLAVE FORANEA conserva el nombre que le dio la 015 (la 016 renombro la tabla, no la clave): se sacan los dos nombres. Si quedara la
-- vieja, su CASCADE seguiria borrando las filas.
--
-- COMO VOLVER ATRAS (no se ejecuta, es la receta, y no se corre sin el OK de Mauro; pierde el consumo ya conservado):
--   DELETE FROM ai_usage_log WHERE user_id IS NULL
--   ALTER TABLE ai_usage_log DROP CONSTRAINT ai_usage_log_user_id_fkey, DROP COLUMN cuenta_borrada, ALTER COLUMN user_id SET NOT NULL,
--     ADD CONSTRAINT ai_usage_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
--   DROP TABLE cuentas_borradas

ALTER TABLE ai_usage_log ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE ai_usage_log
  DROP CONSTRAINT IF EXISTS ai_generation_log_user_id_fkey,
  DROP CONSTRAINT IF EXISTS ai_usage_log_user_id_fkey,
  ADD CONSTRAINT ai_usage_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS cuentas_borradas (
  marca              TEXT        PRIMARY KEY,
  prueba_iniciada_el TIMESTAMPTZ NOT NULL,
  prueba_vence_el    TIMESTAMPTZ NULL,
  borrada_el         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE ai_usage_log ADD COLUMN IF NOT EXISTS cuenta_borrada TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_ai_usage_log_cuenta_borrada ON ai_usage_log (cuenta_borrada) WHERE cuenta_borrada IS NOT NULL;

-- Migration: los pagos se conservan cuando se borra la cuenta (EQE2.2, decision G3)
-- Version: 086
-- Description:
--   pagos.user_id   admite NULL y pasa de ON DELETE CASCADE a ON DELETE SET NULL. Hasta ahora borrar una cuenta borraba tambien sus
--                   pagos, que son el registro de lo cobrado.
--
-- No cambia ninguna fila. Se puede volver a correr.
--
-- LA VALVULA: sin la 086, la app no deja borrar la cuenta a quien tenga pagos y le dice como pedirlo. Con la 086 la puede borrar,
-- salvo que tenga un pago pendiente (Mercado Pago podria aprobarlo despues).
--
-- ANTES DE PRODUCCION: el webhook y el panel de pagos (equipo A) tienen que admitir un pago sin persona.
--
-- COMO VOLVER ATRAS (no se ejecuta, es la receta, y no se corre sin el OK de Mauro; falla si ya hay pagos sin persona):
--   ALTER TABLE pagos DROP CONSTRAINT pagos_user_id_fkey, ALTER COLUMN user_id SET NOT NULL,
--     ADD CONSTRAINT pagos_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE

ALTER TABLE pagos ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE pagos
  DROP CONSTRAINT IF EXISTS pagos_user_id_fkey,
  ADD CONSTRAINT pagos_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;

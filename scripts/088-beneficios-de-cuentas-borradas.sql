-- Migration: borrar la cuenta y volver no devuelve beneficios (EQE5.1, decision J6)
-- Version: 088
-- Description:
--   users.pago_antes             la persona ya habia pagado con una cuenta que borro: el descuento por referido es para el primer pago.
--   users.materias_de_antes      cuantas materias de «Me preparo solo» con algo gratis usado tenia en cuentas que borro: ocupan lugar en el tope.
--   codigos_descuento_usos.canjeado_antes  ya canjeo ese codigo del 100 % por un pase con una cuenta que borro: no lo canjea otra vez.
--   cuentas_borradas.beneficios  lo mismo, con los codigos de descuento usados, mientras la cuenta esta borrada:
--                                {"codigos":[{"id":1,"el":"...","canje":true}],"pago":true,"materias":2}. Vacio ({}) si no habia nada.
--                                Si la persona vuelve, pasa a su cuenta nueva; si no, se borra al anio (O6, lo hace la app en los ingresos).
--
-- No guarda el nombre, el email, el id de la persona, el nombre de sus materias ni el monto de sus pagos. No cambia ninguna fila.
-- Se puede volver a correr. Necesita la 087.
--
-- LA VALVULA: sin la 088 la app borra los beneficios con la cuenta, como hasta ahora.
--
-- EL ORDEN: primero se publica el codigo y despues se corre la 088.
--
-- COMO VOLVER ATRAS (no se ejecuta, es la receta, y no se corre sin el OK de Mauro; pierde lo conservado):
--   ALTER TABLE cuentas_borradas DROP COLUMN beneficios
--   ALTER TABLE users DROP COLUMN pago_antes, DROP COLUMN materias_de_antes
--   ALTER TABLE codigos_descuento_usos DROP COLUMN canjeado_antes
-- OJO: volver a publicar una version anterior a esta (EQE4) con la 088 corrida borra lo conservado en cuanto alguien entra: esa version
-- no conoce la columna y limpia las filas que solo tienen beneficios.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS pago_antes BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS materias_de_antes SMALLINT NOT NULL DEFAULT 0;

ALTER TABLE codigos_descuento_usos ADD COLUMN IF NOT EXISTS canjeado_antes BOOLEAN NOT NULL DEFAULT FALSE;

-- Va ultima a proposito: la app conserva los beneficios recien cuando existe esta columna, o sea con las de arriba ya hechas.
ALTER TABLE cuentas_borradas ADD COLUMN IF NOT EXISTS beneficios JSONB NOT NULL DEFAULT '{}'::jsonb;

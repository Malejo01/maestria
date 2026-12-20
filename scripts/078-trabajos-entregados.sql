-- Migration: el trabajo práctico de «Me preparo solo» se entrega una sola vez por firma (CQ3, decisión D5 de Mauro del 20/12)
-- Version: 078
-- Description:
--   trabajos_entregados   una fila por trabajo entregado a corregir. La clave es (persona, materia, emitido_en): `emitido_en` es la hora
--                         (ms) que lleva la firma del trabajo, así que una firma entrega una sola vez. Reservarla es un INSERT ... ON CONFLICT
--                         DO UPDATE ... WHERE (atómico, sin leer y después escribir). Si la corrección falla, la fila se borra y se puede reintentar.
--                         `corregido_el` distingue «reservada» de «corregida»: se marca cuando la IA devolvió las correcciones. Una fila sin
--                         corregir y reservada hace más de 3 minutos (maxDuration 120 s más margen) se puede retomar: así una función que
--                         murió a mitad de la IA no deja la firma tomada para siempre.
--
-- No guarda el trabajo ni lo escrito: solo que esa firma ya se entregó. El borrador vive en el dispositivo.
--
-- ES ADITIVA E IDEMPOTENTE: una tabla nueva y una columna con ADD COLUMN IF NOT EXISTS (se puede volver a correr en staging). No toca datos existentes.
--
-- LA VÁLVULA: sin la 078 (lib/trabajos-entregados-server.ts, 42P01) la firma vale 24 h y no se revoca, como antes. Con ella vale 7 días.
--   Con la tabla pero sin `corregido_el` (42703) la reserva degrada a ON CONFLICT DO NOTHING, sin retomar filas.
--
-- Uso:
--   npx tsx scripts/run-migration-078.ts --env=staging
--   npx tsx scripts/run-migration-078.ts            (producción: la corre Mauro)

CREATE TABLE IF NOT EXISTS trabajos_entregados (
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  program_id   INTEGER NOT NULL REFERENCES teacher_programs(id) ON DELETE CASCADE,
  emitido_en   BIGINT NOT NULL,
  entregado_el TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  corregido_el TIMESTAMPTZ NULL,
  PRIMARY KEY (user_id, program_id, emitido_en)
);

ALTER TABLE trabajos_entregados ADD COLUMN IF NOT EXISTS corregido_el TIMESTAMPTZ NULL;

COMMENT ON TABLE trabajos_entregados IS 'CQ3 (D5): los trabajos prácticos de «Me preparo solo» ya entregados, para que una firma de 7 días corrija una sola vez. emitido_en es la hora (ms) de la firma.';

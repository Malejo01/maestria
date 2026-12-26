-- Migration: el calendario del instituto y los pases de todas las materias (COM4b, decisiones C277 y C278)
-- Version: 081
-- Description:
--   instituciones.calendario   una lista JSONB de turnos { tipo: 'mesa' | 'cuatrimestre', nombre, desde, hasta } (fechas AAAA-MM-DD).
--                              Es un jsonb y no una tabla: son pocas filas, se editan juntas y nadie las referencia por id
--                              (el pase guarda su fecha al cobrar). Lo carga el admin en /admin/instituciones/[id], sin deploy.
--   pases_del_instituto        el pase que vale para TODAS las materias de una persona en un instituto (COM4c). Una fila por pago.
--
-- Datos personales: ninguno nuevo. La tabla es como pase_hasta, pero de la persona y no de una materia: user_id, instituto, alcance,
--   el nombre del turno y la fecha limite.
--
-- ES ADITIVA E IDEMPOTENTE: una columna con DEFAULT '[]' y una tabla nueva, todo con IF NOT EXISTS (se puede volver a correr en staging).
--   No toca ninguna fila existente, no lleva DROP ni cambia ningun CHECK.
--
-- LA VALVULA: sin la 081 (lib/instituciones-calendario-server.ts, tieneLa081) el calendario es [] y no hay pases del instituto:
--   la app funciona como antes.
--
-- COMO VOLVER ATRAS (no se ejecuta, es la receta, y no se corre sin el OK de Mauro). Quedan sin uso:
--   ALTER TABLE instituciones DROP COLUMN calendario; DROP TABLE pases_del_instituto

ALTER TABLE instituciones ADD COLUMN IF NOT EXISTS calendario JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS pases_del_instituto (
  id             SERIAL      PRIMARY KEY,
  user_id        TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  institucion_id INTEGER     NOT NULL REFERENCES instituciones(id) ON DELETE CASCADE,
  alcance        TEXT        NOT NULL CHECK (alcance IN ('mesa_todas', 'cuatrimestral')),
  turno          TEXT        NOT NULL,
  hasta          DATE        NOT NULL,
  pago_id        INTEGER     NULL UNIQUE REFERENCES pagos(id) ON DELETE SET NULL,
  creado_el      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pases_del_instituto_persona ON pases_del_instituto (user_id, institucion_id, hasta);

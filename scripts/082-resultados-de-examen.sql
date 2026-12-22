-- Migration: «¿Como te fue en la mesa?» guarda la respuesta (COM6a, decision C288)
-- Version: 082
-- Description:
--   resultados_de_examen   una fila por (persona, materia, turno): cual de los tres botones toco ('aprobe', 'no_aprobe', 'no_rendi').
--                          El turno es la fecha del examen (AAAA-MM-DD) o el nombre del turno del calendario (COM6b).
--
-- Datos personales: solo user_id y uno de tres valores fijos. SIN texto libre y SIN nota. Es opcional: no contestar no deja fila.
--
-- ES ADITIVA E IDEMPOTENTE: una tabla nueva con IF NOT EXISTS (se puede volver a correr en staging). No toca ninguna fila existente.
--
-- LA VALVULA: sin la 082 (lib/resultados-de-examen-server.ts, tieneLa082) la ruta responde 200 sin escribir y la pantalla hace lo de
--   siempre; los aprobados siguen saliendo de la materia archivada.
--
-- COMO VOLVER ATRAS (no se ejecuta, es la receta, y no se corre sin el OK de Mauro). Queda sin uso:
--   DROP TABLE resultados_de_examen

CREATE TABLE IF NOT EXISTS resultados_de_examen (
  id          SERIAL      PRIMARY KEY,
  user_id     TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  materia_id  INTEGER     NOT NULL REFERENCES teacher_programs(id) ON DELETE CASCADE,
  turno       TEXT        NOT NULL,
  resultado   TEXT        NOT NULL CHECK (resultado IN ('aprobe', 'no_aprobe', 'no_rendi')),
  creado_el   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, materia_id, turno)
);

CREATE INDEX IF NOT EXISTS idx_resultados_de_examen_materia ON resultados_de_examen (materia_id);

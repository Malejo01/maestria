-- Migration: otro intento a un solo alumno (EQE6.1, decision J11)
-- Version: 089
-- Description:
--   intentos_de_mas  una fila por alumno y tarea: cuantos intentos le sumo su docente y, si la tarea ya vencio, hasta cuando la puede
--                    hacer esa persona (hasta NULL: la fecha de la tarea). Se va con la tarea o con la persona.
--
-- No cambia ninguna fila. Se puede volver a correr.
-- LA VALVULA: sin la 089 no aparece «Darle otro intento» y las tareas siguen como hasta ahora.
-- COMO VOLVER ATRAS (no se ejecuta, y no se corre sin el OK de Mauro; quita los intentos ya dados): DROP TABLE intentos_de_mas

CREATE TABLE IF NOT EXISTS intentos_de_mas (
  assignment_id INTEGER     NOT NULL REFERENCES classroom_assignments(id) ON DELETE CASCADE,
  user_id       TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cuantos       SMALLINT    NOT NULL DEFAULT 1 CHECK (cuantos BETWEEN 0 AND 50),
  hasta         TIMESTAMPTZ NULL,
  creado_el     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (assignment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_intentos_de_mas_user ON intentos_de_mas (user_id);

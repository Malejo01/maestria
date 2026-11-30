-- Migration: Mandar la práctica que le corresponde a cada uno (tanda AD, AD3)
-- Version: 053
-- Description:
--   Desde el reporte del diagnóstico de un grupo, «Mandar la práctica que le
--   corresponde a cada uno» arma UNA práctica por unidad, para los alumnos que
--   salieron flojos en esa unidad. Aprobarla es un paso aparte (AC2) y puede
--   ser horas después de generarla, así que a quién va cada práctica se guarda
--   acá, entre generarla y aprobarla; y queda para poder deshacer el reparto.
--     repartos_de_practica  un «Mandar la práctica» (del grupo, de un diagnóstico)
--       deshecho_el         cuándo se deshizo (NULL: sigue en pie)
--     reparto_practicas     una práctica de ese reparto
--       user_ids            los alumnos a los que va
--       plan                el cuestionario planeado (temas y preguntas), JSON
--       teacher_quiz_id     el cuestionario generado (NULL hasta generarlo)
--       assignment_id       la tarea creada al aprobar (NULL hasta aprobarla)
--       asignada_el         desde cuándo corre el «Deshacer» de 24 h
--
-- ES ADITIVA E IDEMPOTENTE. Depende de la 027 (diagnosticos) y de la 052 (las
-- tareas para varios alumnos).
--
-- LA VÁLVULA: sin la 053 (lib/reparto-practica-server.ts, tieneLa053) el botón
-- no aparece y nada lee estas tablas; el reporte funciona como antes.

CREATE TABLE IF NOT EXISTS repartos_de_practica (
  id             SERIAL PRIMARY KEY,
  teacher_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  classroom_id   INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  diagnostico_id INTEGER NULL REFERENCES diagnosticos(id) ON DELETE SET NULL,
  creado_el      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deshecho_el    TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_repartos_practica_grupo ON repartos_de_practica(classroom_id, diagnostico_id);

CREATE TABLE IF NOT EXISTS reparto_practicas (
  id              SERIAL PRIMARY KEY,
  reparto_id      INTEGER NOT NULL REFERENCES repartos_de_practica(id) ON DELETE CASCADE,
  unidad_id       TEXT NULL,
  titulo          TEXT NOT NULL,
  plan            JSONB NOT NULL,
  user_ids        TEXT[] NOT NULL DEFAULT '{}',
  teacher_quiz_id INTEGER NULL REFERENCES teacher_quizzes(id) ON DELETE SET NULL,
  assignment_id   INTEGER NULL REFERENCES classroom_assignments(id) ON DELETE SET NULL,
  asignada_el     TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_reparto_practicas_reparto ON reparto_practicas(reparto_id);

-- Reserva de la generación: dos pedidos a la vez para la misma práctica no gastan dos veces.
ALTER TABLE reparto_practicas ADD COLUMN IF NOT EXISTS generando_desde TIMESTAMPTZ NULL;

COMMENT ON COLUMN reparto_practicas.generando_desde IS 'AD3: desde cuándo se está generando esta práctica (reserva de 5 minutos). NULL: nadie la está generando. La pone y la suelta POST .../reparto/[repartoId]/generar.';

COMMENT ON TABLE repartos_de_practica IS 'AD3 (tanda AD): un «Mandar la práctica que le corresponde a cada uno» desde el reporte del diagnóstico de un grupo. Se deshace durante 24 h.';

COMMENT ON TABLE reparto_practicas IS 'AD3 (tanda AD): una práctica del reparto (una por unidad) y los alumnos a los que va. teacher_quiz_id y assignment_id se completan al generarla y al aprobarla.';

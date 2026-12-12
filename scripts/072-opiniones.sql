-- Migration: la encuesta de «Me preparo solo» (tanda BR, BR4)
-- Version: 072
-- Description:
--   opiniones_materia: lo que contesta (o cierra sin contestar) cada alumno, una sola vez por
--   materia y momento. 'segunda_practica' = tras la 2.ª práctica o TP; 'post_examen' = junto a
--   «¿Cómo te fue?». `cerrada` = la tarjeta se cerró sin contestar (no vuelve a aparecer).
--   `puntaje` 1 a 5 (NULL si solo la cerró), `recomendaria` 'si' | 'tal_vez' | 'no' (solo la 2.ª práctica),
--   `comentario` hasta 500 caracteres.
--
-- ES ADITIVA E IDEMPOTENTE. Una tabla nueva; no toca nada existente. Sin mails.
--
-- LA VÁLVULA: sin la 072, la tarjeta no aparece (GET dice que no hay nada pendiente), guardar
-- responde 409 y /admin/opiniones avisa que falta la migración. Nada da 500 por eso.
--
-- Uso:
--   npx tsx scripts/run-migration-072.ts --env=staging

CREATE TABLE IF NOT EXISTS opiniones_materia (
  id           SERIAL      PRIMARY KEY,
  user_id      TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  materia_id   INTEGER     NOT NULL REFERENCES teacher_programs(id) ON DELETE CASCADE,
  momento      TEXT        NOT NULL CHECK (momento IN ('segunda_practica', 'post_examen')),
  puntaje      SMALLINT    NULL CHECK (puntaje BETWEEN 1 AND 5),
  recomendaria TEXT        NULL CHECK (recomendaria IN ('si', 'tal_vez', 'no')),
  comentario   TEXT        NULL CHECK (char_length(comentario) <= 500),
  cerrada      BOOLEAN     NOT NULL DEFAULT FALSE,
  creada_el    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizada_el TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, materia_id, momento)
);

CREATE INDEX IF NOT EXISTS idx_opiniones_materia_momento ON opiniones_materia (momento, creada_el DESC)

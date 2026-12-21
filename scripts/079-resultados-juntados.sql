-- Migration: lo que la alumna practicó en otro aparato llega a la materia de su cuenta, y se puede deshacer (CZ2, decisiones C204 y C205)
-- Version: 079
-- Description:
--   autodidacta_resultados.movido_de   la materia (teacher_programs.id) de la que vino la fila cuando el traspaso de una invitada a su cuenta
--                                      juntó los resultados de la materia duplicada en la materia activa de la cuenta. NULL en toda fila
--                                      que nunca se movió. Sin FK a propósito: si algún día se borra la materia de origen, la marca queda.
--
-- Solo se juntan los resultados. Los usos gratis (autodidacta_usos), los trabajos prácticos (trabajos_entregados), las opiniones
-- (opiniones_materia) y los intentos (quiz_attempts) no se mueven de materia.
--
-- ES ADITIVA E IDEMPOTENTE: una columna nula con ADD COLUMN IF NOT EXISTS (se puede volver a correr en staging). No toca datos existentes.
--
-- LA VÁLVULA: sin la 079 (lib/valvulas-institucion.ts, tieneLa079) el traspaso es el de siempre: la materia duplicada se archiva con
--   lo que tenía. Con ella, los resultados pasan antes a la materia de la cuenta y la duplicada queda archivada y vacía (y no se lista).
--
-- CÓMO VOLVER ATRÁS (no se ejecuta; es la receta). Deja todo como antes: la materia de origen sigue existiendo, archivada.
--   UPDATE autodidacta_resultados SET program_id = movido_de, movido_de = NULL WHERE movido_de IS NOT NULL;
--
-- Uso:
--   npx tsx scripts/run-migration-079.ts --env=staging
--   npx tsx scripts/run-migration-079.ts            (producción: la corre Mauro)

ALTER TABLE autodidacta_resultados ADD COLUMN IF NOT EXISTS movido_de INTEGER NULL;

COMMENT ON COLUMN autodidacta_resultados.movido_de IS 'CZ2 (C204): la materia de la que vino la fila al juntar dos aparatos en el traspaso de una invitada. Sin FK. NULL si nunca se movió.';

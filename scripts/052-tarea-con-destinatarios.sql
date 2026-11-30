-- Migration: Una tarea para varios alumnos del grupo (tanda AD, AD3a)
-- Version: 052
-- Description:
--   Hasta ahora una asignación (classroom_assignments) iba a todo el grupo, o a
--   UN alumno (solo_user_id / solo_invitacion_id, migración 028). Esta tabla
--   permite un subconjunto: una fila por destinatario.
--     assignment_id   la tarea; se borra con ella
--     user_id         el alumno con cuenta (o invitado) del grupo
--     invitation_id   el alumno agregado que todavía no entró (classroom_invitations)
--   Exactamente uno de los dos por fila. La asignación se marca con
--   classroom_assignments.para_varios = TRUE: la marca decide quién la ve, no
--   que haya filas (con la marca y sin filas, nadie la ve). Sin la marca se
--   comporta como siempre: del grupo, o individual si trae solo_*.
--
--   Al usarse una invitación (lib/invitacion-al-entrar-server.ts) sus filas
--   pasan de invitation_id a user_id antes de borrarla; ver
--   lib/destinatarios-server.ts (consultaDeTraspasoDeLista).
--
-- ES ADITIVA E IDEMPOTENTE. Depende de la 028 sólo por classroom_invitations
-- (que existe desde antes). Sólo agrega una columna con DEFAULT FALSE a
-- classroom_assignments: todo lo existente queda del grupo.
--
-- LA VÁLVULA: sin la 052 nada lee esta tabla (lib/destinatarios-server.ts
-- pregunta con to_regclass) y crearTareaParaAlumnos devuelve
-- { ok: false, motivo: 'sin052' }: las tareas siguen siendo del grupo o de uno.

CREATE TABLE IF NOT EXISTS classroom_assignment_alumnos (
  id            SERIAL PRIMARY KEY,
  assignment_id INTEGER NOT NULL REFERENCES classroom_assignments(id) ON DELETE CASCADE,
  user_id       TEXT NULL REFERENCES users(id) ON DELETE CASCADE,
  invitation_id INTEGER NULL REFERENCES classroom_invitations(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT classroom_assignment_alumnos_uno_check CHECK ((user_id IS NOT NULL) <> (invitation_id IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_assignment_alumnos_user ON classroom_assignment_alumnos(assignment_id, user_id) WHERE user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_assignment_alumnos_inv ON classroom_assignment_alumnos(assignment_id, invitation_id) WHERE invitation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_assignment_alumnos_user ON classroom_assignment_alumnos(user_id) WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_assignment_alumnos_inv ON classroom_assignment_alumnos(invitation_id) WHERE invitation_id IS NOT NULL;

ALTER TABLE classroom_assignments ADD COLUMN IF NOT EXISTS para_varios BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN classroom_assignments.para_varios IS 'AD3a (tanda AD): TRUE si la tarea va a los alumnos de classroom_assignment_alumnos. La marca decide, no que haya filas: con TRUE y sin filas nadie la ve (nunca pasa a ser del grupo).';

COMMENT ON TABLE classroom_assignment_alumnos IS 'AD3a (tanda AD): los destinatarios de una tarea con para_varios = TRUE. La marca decide: sin la marca, la tarea es del grupo o individual (solo_*); con la marca, solo la ven los de esta tabla.';

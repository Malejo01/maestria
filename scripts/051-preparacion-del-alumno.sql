-- Migration: Qué prepara el alumno y para cuándo (tanda AE, AE1)
-- Version: 051
-- Description:
--   Lo que hasta ahora era un texto libre (`contexto`, migración 025) pasa a
--   tener forma, en la invitación y en la membresía (donde vive `contexto`):
--     preparacion        mesa | parcial_final | ingreso | apoyo | otro | NULL
--     preparacion_otro   texto corto, sólo con 'otro'
--     fecha_examen       la fecha del examen, si el docente la sabe
--   Los escribe POST /api/teacher/alumnos («Agregar alumno») y la ficha; al
--   aceptar la invitación pasan a la membresía igual que hoy pasa `contexto`
--   (lib/invitacion-al-entrar-server.ts).
--
--   `contexto` se queda: para los alumnos ya cargados y como respaldo.
--   La materia sin temario («Otra materia», AE1/AE3) NO necesita columna: es
--   una teacher_programs con `units = '[]'` (el esquema ya lo permite).
--
-- ES ADITIVA E IDEMPOTENTE. No depende de la 037 a la 050.
--
-- LA VÁLVULA: sin la 051, el modal funciona como antes (texto libre y una
-- materia existente), «Otra materia» no aparece y nada lee estas columnas
-- sin pasar por to_jsonb (lib/preparacion-server.ts).

ALTER TABLE classroom_invitations ADD COLUMN IF NOT EXISTS preparacion TEXT;
ALTER TABLE classroom_invitations ADD COLUMN IF NOT EXISTS preparacion_otro TEXT;
ALTER TABLE classroom_invitations ADD COLUMN IF NOT EXISTS fecha_examen DATE;

ALTER TABLE classroom_members ADD COLUMN IF NOT EXISTS preparacion TEXT;
ALTER TABLE classroom_members ADD COLUMN IF NOT EXISTS preparacion_otro TEXT;
ALTER TABLE classroom_members ADD COLUMN IF NOT EXISTS fecha_examen DATE;

DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'classroom_invitations_preparacion_check') THEN ALTER TABLE classroom_invitations ADD CONSTRAINT classroom_invitations_preparacion_check CHECK (preparacion IS NULL OR preparacion IN ('mesa', 'parcial_final', 'ingreso', 'apoyo', 'otro')); END IF; END $$;

DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'classroom_members_preparacion_check') THEN ALTER TABLE classroom_members ADD CONSTRAINT classroom_members_preparacion_check CHECK (preparacion IS NULL OR preparacion IN ('mesa', 'parcial_final', 'ingreso', 'apoyo', 'otro')); END IF; END $$;

COMMENT ON COLUMN classroom_invitations.preparacion IS 'AE1 (tanda AE): mesa | parcial_final | ingreso | apoyo | otro. La escribe «Agregar alumno»; pasa a classroom_members al entrar.';
COMMENT ON COLUMN classroom_members.preparacion IS 'AE1 (tanda AE): copiada de la invitación al entrar; la edita la ficha.';
COMMENT ON COLUMN classroom_members.fecha_examen IS 'AE1 (tanda AE): la fecha del examen, si el docente la sabe. «Esta semana» avisa a 14 días.';

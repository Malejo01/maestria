-- Migration: una sola materia activa por alumno y programa compartido (tanda BR, BR2b)
-- Version: 073
-- Description:
--   El alta de «Me preparo solo» desde un link de programa (BR2) es idempotente por programa: si el alumno ya tiene la
--   materia de ese programa, va a esa. Con dos pestañas a la vez, el chequeo en el INSERT no alcanza y se podían crear dos.
--   Este índice único PARCIAL lo impide en la base: solo cuenta las materias personales activas que salieron de un
--   programa compartido (las que armó el alumno, las archivadas y las ya copiadas con otro programa quedan afuera).
--
-- ES ADITIVA E IDEMPOTENTE: solo un índice (IF NOT EXISTS). No toca datos.
--
-- LA VÁLVULA: sin la 073 todo anda como antes (el INSERT lleva `ON CONFLICT DO NOTHING` sin target, que sin el índice
-- no hace nada, y el `WHERE NOT EXISTS` sigue cubriendo el caso común). Si ya hubiera dos materias activas del mismo
-- alumno y programa, crear el índice falla: hay que archivar la repetida antes de correrla.
--
-- Uso:
--   npx tsx scripts/run-migration-073.ts --env=staging

CREATE UNIQUE INDEX IF NOT EXISTS uq_teacher_programs_programa_alumno
  ON teacher_programs (user_id, programa_compartido_id)
  WHERE personal = TRUE AND status = 'active' AND programa_compartido_id IS NOT NULL

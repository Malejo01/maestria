-- Migration: quien era de un curso que se cerro (L54, C662)
-- Version: 092
-- Description:
--   teacher_programs.curso_cerrado_id  El curso cerrado del que era la materia. Al cerrar un curso `curso_id` queda en NULL, y sin
--                                      esto no se le puede decir al alumno que el curso se cerro.
--   Lo anota un disparador DIFERIDO (corre al final de la transaccion, con el curso ya marcado cerrado), asi vale para todos los
--   caminos que cierran sin tocarlos. Salir de un curso abierto, o que lo quiten, deja la columna en NULL.
--
-- Aditiva e idempotente: se puede volver a correr. No rellena los cursos ya cerrados.
--
-- LA VALVULA: sin la 092, lib/curso-cerrado-server.ts (42703) responde que no y todo se ve como antes.
--
-- COMO VOLVER ATRAS (no se ejecuta, es la receta, y no se corre sin el OK de Mauro):
--   DROP TRIGGER anotar_curso_cerrado ON teacher_programs
--   DROP FUNCTION anotar_curso_cerrado()
--   ALTER TABLE teacher_programs DROP COLUMN curso_cerrado_id

ALTER TABLE teacher_programs ADD COLUMN IF NOT EXISTS curso_cerrado_id INTEGER NULL REFERENCES cursos_institucion(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION anotar_curso_cerrado() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN UPDATE teacher_programs SET curso_cerrado_id = (SELECT id FROM cursos_institucion WHERE id = OLD.curso_id AND cerrado_el IS NOT NULL) WHERE id = NEW.id; RETURN NULL; END $$;

DROP TRIGGER IF EXISTS anotar_curso_cerrado ON teacher_programs;

CREATE CONSTRAINT TRIGGER anotar_curso_cerrado AFTER UPDATE OF curso_id ON teacher_programs DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (OLD.curso_id IS NOT NULL AND NEW.curso_id IS NULL) EXECUTE FUNCTION anotar_curso_cerrado();

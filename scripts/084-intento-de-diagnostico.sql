-- Migration: el intento dice que fue de un diagnostico (EQD1.4, decision F4)
-- Version: 084
-- Description:
--   quiz_attempts.fue_diagnostico   TRUE si el intento fue de un diagnostico. Lo escribe POST /api/quiz/save-result (y la materia de
--                                   ejemplo). Hasta ahora solo lo decia teacher_quizzes.tipo: al borrar el cuestionario se perdia y el
--                                   intento pasaba a verse como uno comun, con la clave.
--   relleno                         se marcan los intentos cuya tarea y cuestionario de diagnostico todavia existen. Los de cuestionarios
--                                   ya borrados no se pueden distinguir y quedan como estan.
--
-- Aditiva e idempotente: se puede volver a correr (marca lo que se haya guardado entre la migracion y el deploy).
--
-- LA VALVULA: sin la 084, lib/fue-diagnostico-sql.ts lee la columna con to_jsonb (da NULL) y lib/fue-diagnostico-server.ts no la
-- escribe. Todo sigue como antes.
--
-- COMO VOLVER ATRAS (no se ejecuta, es la receta, y no se corre sin el OK de Mauro):
--   ALTER TABLE quiz_attempts DROP COLUMN fue_diagnostico
--   y redeploy (la app recuerda que la columna estaba).

ALTER TABLE quiz_attempts ADD COLUMN IF NOT EXISTS fue_diagnostico BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE quiz_attempts att SET fue_diagnostico = TRUE
FROM classroom_assignments a
JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
WHERE a.id = att.assignment_id
  AND to_jsonb(q) ->> 'tipo' = 'diagnostico'
  AND att.fue_diagnostico = FALSE;

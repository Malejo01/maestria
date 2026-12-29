-- Migration: el alumno se entera de que una tarea cambio de fecha o se reabrio (EQE6.2, decision J11)
-- Version: 090
-- Description:
--   classroom_assignments.cambio     'fecha' o 'reabierta': el ultimo cambio que la docente hizo despues de mandarla. NULL: ninguno.
--   classroom_assignments.cambio_el  cuando fue. La campanita del alumno avisa una vez por cambio.
--
-- No cambia ninguna fila: lo que ya cambio antes no avisa. Se puede volver a correr.
-- LA VALVULA: sin la 090 la fecha se guarda igual y no hay aviso.
-- COMO VOLVER ATRAS (no se ejecuta, y no se corre sin el OK de Mauro): ALTER TABLE classroom_assignments DROP COLUMN cambio, DROP COLUMN cambio_el

ALTER TABLE classroom_assignments ADD COLUMN IF NOT EXISTS cambio TEXT NULL;

-- Va ultima: es la que mira la app para saber si la 090 esta.
ALTER TABLE classroom_assignments ADD COLUMN IF NOT EXISTS cambio_el TIMESTAMPTZ NULL;

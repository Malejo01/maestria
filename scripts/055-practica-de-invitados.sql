-- Migration: Apagar la práctica de invitados por grupo (tanda AG, AG8)
-- Version: 055
-- Description:
--   Un invitado (entró a un grupo con su nombre, sin cuenta) puede practicar el
--   temario de su grupo, hasta 3 veces por día. El docente puede apagarlo por
--   grupo, desde la configuración del grupo (es una opción secundaria).
--     classrooms.practica_invitados  true = los invitados practican el temario (por defecto)
--                                    false = los invitados sólo hacen las tareas que manda el docente
--
-- ES ADITIVA E IDEMPOTENTE. Una columna con valor por defecto true: los grupos
-- que ya existen quedan con la práctica prendida, como antes.
--
-- LA VÁLVULA: sin la 055 (lib/practica-invitado-server.ts, tieneLa055) la
-- práctica de invitados queda prendida en todos los grupos y la opción no
-- aparece en la configuración del grupo: la app funciona como antes.

ALTER TABLE classrooms ADD COLUMN IF NOT EXISTS practica_invitados BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN classrooms.practica_invitados IS 'AG8: si los invitados (sin cuenta) del grupo pueden practicar el temario. Por defecto true; el docente la apaga desde la configuración del grupo.';

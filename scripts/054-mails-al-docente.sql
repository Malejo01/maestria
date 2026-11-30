-- Migration: Mails al docente (tanda AI, AI1)
-- Version: 054
-- Description:
--   La base de los mails de activación al docente (bienvenida, «tu alumno
--   practicó», aviso de los lunes).
--     mails_preferencias  qué mails quiere cada docente. Sin fila = todo activado.
--       baja_total_el     cuándo pidió «No quiero ningún mail» (NULL: no la pidió)
--     mails_enviados      qué se mandó, a quién y cuándo, para no repetir y medir
--       clave             identifica el envío dentro de su tipo (ej. un día)
--       estado            enviado | omitido | error
--       resend_id         el id que devuelve Resend (NULL si no se mandó)
--       motivo            por qué se omitió o falló (sin datos personales)
--       abierto_el        cuándo lo abrió, si Resend lo informa
--
-- OJO: el CHECK de `tipo` en mails_enviados lista los cinco tipos de mail. Un tipo
-- nuevo pide una migración nueva que lo amplíe (si no, el INSERT falla y la puerta
-- de lib/email/enviar-server.ts devuelve 'error_interno').
--
-- LA VÁLVULA: sin esta migración (lib/email/enviar-server.ts, tieneLa054) no se
-- manda ni se registra ningún mail y /cuenta/avisos muestra «Todavía no
-- disponible»: la app funciona como antes.
--
-- ES ADITIVA E IDEMPOTENTE. Depende de la tabla users.
--
CREATE TABLE IF NOT EXISTS mails_preferencias (
  user_id        TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  bienvenida     BOOLEAN NOT NULL DEFAULT true,
  semanal        BOOLEAN NOT NULL DEFAULT true,
  practico       BOOLEAN NOT NULL DEFAULT true,
  baja_total_el  TIMESTAMPTZ,
  actualizado_el TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mails_enviados (
  id         SERIAL PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tipo       TEXT NOT NULL CHECK (tipo IN ('bienvenida_1', 'bienvenida_2', 'bienvenida_3', 'practico', 'semanal')),
  clave      TEXT NOT NULL,
  estado     TEXT NOT NULL CHECK (estado IN ('enviado', 'omitido', 'error')),
  resend_id  TEXT,
  motivo     TEXT,
  creado_el  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  abierto_el TIMESTAMPTZ,
  UNIQUE (user_id, tipo, clave)
);

CREATE INDEX IF NOT EXISTS idx_mails_enviados_tipo ON mails_enviados (tipo, creado_el);

COMMENT ON TABLE mails_preferencias IS 'AI1 (tanda AI): qué mails quiere cada docente. Sin fila = todo activado. Los escribe /cuenta/avisos y el link de baja.';
COMMENT ON TABLE mails_enviados IS 'AI1 (tanda AI): registro de envíos (lib/email/enviar-server.ts). UNIQUE(user_id, tipo, clave) hace idempotente cada envío.';

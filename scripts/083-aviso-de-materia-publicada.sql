-- Migration: el aviso por mail cuando se publica la materia que alguien pidio (COM8a, decisiones C294 y C295)
-- Version: 083
-- Description:
--   avisos_de_pedido      una fila por (programa pedido, persona que lo pidio y tildo «Avisame por mail cuando este lista»).
--                         user_id es quien pidio (el invitado del portal o la cuenta: ya es una fila de users).
--                         email    vive SOLO hasta mandar el aviso: se pone en NULL al mandarlo, al omitirlo, al archivar el borrador
--                                  y a los 90 dias sin publicar. Sin la casilla, el email no se guarda en ningun lado.
--                         texto_version  que texto de la casilla vio la persona (consentimiento).
--                         estado   pendiente | enviado | omitido | error.
--   mails_enviados.tipo   el CHECK suma 'materia_publicada' (el aviso se registra ahi, clave materia-<programa>).
--
-- SIN HUECO (el molde de la 065): el CHECK nuevo se agrega con otro nombre y NOT VALID (ya rige para las filas nuevas), recien despues se
-- borran los viejos (el de la 054 y el de la 065) y se valida el nuevo (las filas de siempre cumplen: lista un superconjunto). En ningun
-- momento hay una tabla sin CHECK. IDEMPOTENTE: run-migration-083.ts no vuelve a tocar el CHECK si el nuevo ya esta validado; si una
-- corrida se corto a la mitad, la primera sentencia limpia lo que quedo y vuelve a empezar. La tabla es CREATE ... IF NOT EXISTS.
--
-- NOTA: VALIDATE CONSTRAINT toma SHARE UPDATE EXCLUSIVE sobre mails_enviados: no bloquea lecturas ni escrituras, pero si hay otro
--   VACUUM o DDL corriendo espera; conviene correrla con la app tranquila.
--
-- LA VALVULA: sin la 083 (lib/pedido-de-materia-server.ts, tieneLa083) el formulario no muestra la casilla y el pedido es el de hoy;
-- lib/email/tipos-server.ts mira el CHECK y, mientras no nombre 'materia_publicada', ese tipo no se manda.
--
-- COMO VOLVER ATRAS (no se ejecuta, es la receta, y no se corre sin el OK de Mauro). Queda sin uso:
--   DROP TABLE avisos_de_pedido   (el CHECK ampliado de mails_enviados puede quedar: lista un superconjunto)

CREATE TABLE IF NOT EXISTS avisos_de_pedido (
  id            SERIAL      PRIMARY KEY,
  programa_id   INTEGER     NOT NULL REFERENCES programas_compartidos(id) ON DELETE CASCADE,
  user_id       TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email         TEXT        NULL,
  consentido_el TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  texto_version TEXT        NOT NULL,
  enviado_el    TIMESTAMPTZ NULL,
  estado        TEXT        NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'enviado', 'omitido', 'error')),
  UNIQUE (programa_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_avisos_de_pedido_email_vivo ON avisos_de_pedido (consentido_el) WHERE email IS NOT NULL;

ALTER TABLE mails_enviados DROP CONSTRAINT IF EXISTS mails_enviados_tipo_check_cm;

ALTER TABLE mails_enviados ADD CONSTRAINT mails_enviados_tipo_check_cm CHECK (
  tipo IN ('bienvenida_1', 'bienvenida_2', 'bienvenida_3', 'practico', 'semanal', 'resumen_lunes', 'invitado_sin_entrar', 'examen_cerca', 'alerta_gasto', 'materia_publicada')
) NOT VALID;

ALTER TABLE mails_enviados DROP CONSTRAINT IF EXISTS mails_enviados_tipo_check_ay;

ALTER TABLE mails_enviados DROP CONSTRAINT IF EXISTS mails_enviados_tipo_check;

ALTER TABLE mails_enviados VALIDATE CONSTRAINT mails_enviados_tipo_check_cm;

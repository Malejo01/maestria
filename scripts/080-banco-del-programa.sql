-- Migration: el banco de preguntas por programa compartido (COM2a, decisiones C262, C263 y C270)
-- Version: 080
-- Description:
--   banco_programa_preguntas   una fila por pregunta verificada, por programa y por tema. La clave del tema es el NOMBRE normalizado
--                              (tema_clave) y no el id, porque el temario renumera sus ids en cada edicion. UNIQUE (programa_id, huella).
--   banco_programa_servidas    que pregunta le salio a cada usuario. PK (user_id, pregunta_id), con cascada en las dos puntas.
--   banco_programa_lotes       cada armado del banco: lo estimado, el tope, lo gastado y el estado. Un solo lote 'corriendo' por programa.
--
-- Ningun dato personal: las preguntas no llevan nada de una alumna, servidas guarda solo el id, pedido_por es el id del admin.
--
-- ES ADITIVA E IDEMPOTENTE: tres tablas nuevas y sus indices, todo con IF NOT EXISTS (se puede volver a correr en staging).
--   No toca ninguna tabla ni dato existente.
--
-- LA VALVULA: sin la 080 (lib/programas-compartidos-banco-server.ts, tieneLa080) el banco no existe: ninguna funcion lee ni escribe
--   y la practica genera como siempre. La variable MAESTRIA_BANCO_DEL_PROGRAMA=1 es la segunda llave.
--
-- COMO VOLVER ATRAS (no se ejecuta, es la receta, y no se corre sin el OK de Mauro). Las tablas pueden quedar sin uso:
--   DROP TABLE banco_programa_servidas, banco_programa_lotes, banco_programa_preguntas
--
-- Uso:
--   npx tsx scripts/run-migration-080.ts --env=staging
--   npx tsx scripts/run-migration-080.ts            (produccion: la corre Mauro)

CREATE TABLE IF NOT EXISTS banco_programa_preguntas (
  id              SERIAL      PRIMARY KEY,
  programa_id     INTEGER     NOT NULL REFERENCES programas_compartidos(id) ON DELETE CASCADE,
  unidad_clave    TEXT        NOT NULL,
  tema_clave      TEXT        NOT NULL,
  tema_nombre     TEXT        NOT NULL,
  tipo            TEXT        NOT NULL,
  pregunta        JSONB       NOT NULL,
  huella          TEXT        NOT NULL,
  firma_numerica  TEXT        NULL,
  verificacion    TEXT        NOT NULL CHECK (verificacion IN ('ok', 'no_aplica')),
  origen          TEXT        NOT NULL CHECK (origen IN ('lote', 'reposicion', 'pase')),
  modelo          TEXT        NOT NULL,
  estado          TEXT        NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'retirada')),
  retirada_motivo TEXT        NULL,
  creada_el       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (programa_id, huella)
);

CREATE INDEX IF NOT EXISTS idx_banco_programa_tema ON banco_programa_preguntas (programa_id, tema_clave) WHERE estado = 'activa';

CREATE TABLE IF NOT EXISTS banco_programa_servidas (
  user_id     TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pregunta_id INTEGER     NOT NULL REFERENCES banco_programa_preguntas(id) ON DELETE CASCADE,
  servida_el  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, pregunta_id)
);

CREATE TABLE IF NOT EXISTS banco_programa_lotes (
  id               SERIAL        PRIMARY KEY,
  programa_id      INTEGER       NOT NULL REFERENCES programas_compartidos(id) ON DELETE CASCADE,
  unidad_clave     TEXT          NULL,
  pedido_por       TEXT          NULL REFERENCES users(id) ON DELETE SET NULL,
  estimado_usd     NUMERIC(12,6) NOT NULL,
  tope_usd         NUMERIC(12,6) NOT NULL,
  gastado_usd      NUMERIC(12,6) NOT NULL DEFAULT 0,
  preguntas_nuevas INTEGER       NOT NULL DEFAULT 0,
  descartadas      INTEGER       NOT NULL DEFAULT 0,
  estado           TEXT          NOT NULL DEFAULT 'corriendo' CHECK (estado IN ('corriendo', 'terminado', 'cortado', 'fallido')),
  empezado_el      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  terminado_el     TIMESTAMPTZ   NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_banco_programa_lote_corriendo ON banco_programa_lotes (programa_id) WHERE estado = 'corriendo';

CREATE INDEX IF NOT EXISTS idx_banco_programa_servidas_pregunta ON banco_programa_servidas (pregunta_id);

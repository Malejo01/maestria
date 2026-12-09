-- Migration: utm_content en los hitos del docente (tanda BF, BF3)
-- Version: 067
-- Description:
--   hitos_docente.utm_content: lo que distingue un anuncio de otro dentro de la
--   misma campaña. Se guarda en la fila `registro`, junto a utm_source,
--   utm_medium y utm_campaign (064). /admin/embudo filtra por campaña y anuncio.
--
-- ES ADITIVA E IDEMPOTENTE. Una columna nueva, nullable; no toca nada existente.
--
-- LA VÁLVULA: sin la 067 (lib/hitos-server.ts, tieneLa067) el hito se guarda
-- igual, sin utm_content (y si la columna no existe de verdad, el error 42703
-- se atrapa y se reintenta sin ella); el filtro por anuncio del embudo no
-- aparece. El registro anda como antes.
--
-- Uso:
--   npx tsx scripts/run-migration-067.ts --env=staging

ALTER TABLE hitos_docente ADD COLUMN IF NOT EXISTS utm_content TEXT;

CREATE INDEX IF NOT EXISTS idx_hitos_docente_utm_campana ON hitos_docente (utm_campaign, utm_content) WHERE hito = 'registro'

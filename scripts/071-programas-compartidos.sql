-- Migration: programas compartidos (tanda BR, BR1) y consentimiento por materia (BR3)
-- Version: 071
-- Description:
--   programas_compartidos: una plantilla de solo lectura que arma Mauro desde /admin/programas
--   (nombre, carrera, año, nivel, temario con unidades y temas). NO es la materia de nadie: el alumno
--   que entra por /preparar?programa=<slug> recibe una COPIA en «Me preparo solo» (BR2).
--   El slug se genera al publicar por primera vez y no cambia más. El archivo original no se guarda.
--
--   teacher_programs.programa_compartido_id: de qué programa compartido salió la materia (NULL: la armó
--   el alumno). Si el programa se corrige después, las materias ya creadas no cambian solas.
--   teacher_programs.compartir_con_profe / compartido_en / retirado_en: el consentimiento del alumno
--   para que el profe vea su progreso en esa materia (BR3). Desmarcado por defecto; retirarlo lo apaga
--   en el momento y deja la fecha.
--
-- ES ADITIVA E IDEMPOTENTE: una tabla nueva y columnas nuevas (nullable o con valor por defecto).
--
-- LA VÁLVULA: sin la 071, /admin/programas avisa que falta la migración, /preparar?programa=… muestra
-- «Este link ya no está activo» y «Me preparo solo» funciona como antes.
--
-- Uso:
--   npx tsx scripts/run-migration-071.ts --env=staging

CREATE TABLE IF NOT EXISTS programas_compartidos (
  id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE,
  nombre TEXT NOT NULL,
  carrera TEXT NOT NULL DEFAULT '',
  anio SMALLINT NULL,
  nivel TEXT NOT NULL DEFAULT 'Superior' CHECK (nivel IN ('Primario', 'Secundario', 'Superior')),
  temario JSONB NOT NULL,
  perfil JSONB NULL,
  archivo_nombre TEXT NULL,
  estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'publicado', 'archivado')),
  creado_por TEXT NOT NULL,
  creado_el TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  actualizado_el TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  publicado_el TIMESTAMP WITH TIME ZONE NULL
);

CREATE INDEX IF NOT EXISTS idx_programas_compartidos_estado ON programas_compartidos (estado, creado_el DESC);

ALTER TABLE teacher_programs ADD COLUMN IF NOT EXISTS programa_compartido_id INTEGER NULL REFERENCES programas_compartidos(id) ON DELETE SET NULL;

ALTER TABLE teacher_programs ADD COLUMN IF NOT EXISTS compartir_con_profe BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE teacher_programs ADD COLUMN IF NOT EXISTS compartido_en TIMESTAMP WITH TIME ZONE NULL;

ALTER TABLE teacher_programs ADD COLUMN IF NOT EXISTS retirado_en TIMESTAMP WITH TIME ZONE NULL;

CREATE INDEX IF NOT EXISTS idx_teacher_programs_programa_compartido ON teacher_programs (programa_compartido_id) WHERE programa_compartido_id IS NOT NULL

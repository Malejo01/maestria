import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * LS188 · El resto de las pantallas con clases sueltas de shadcn (`text-sm`, `rounded-xl`, `bg-card`, `*-primary`…), ya con
 * los tokens del sistema. Chequeo léxico: parte de esto vive en estados que ninguna prueba de pantalla abre.
 * `text-[15px]` queda permitido: es el tamaño de `cuerpo` y un campo no puede llevar su negrita.
 */
const ARCHIVOS = [
  'components/diagnostic-course-report.tsx',
  'components/alumno/ensayo-en-historial.tsx',
  'components/answer-recap.tsx',
  'components/tips-chest.tsx',
  'app/(app)/teacher/diagnostico/vista.tsx',
  'components/explicacion-markdown.tsx',
  'components/docente/valorar-pregunta.tsx',
  'components/loading-screen.tsx',
  'components/docente/importar-alumnos.tsx',
  'components/docente/grupo/tareas-del-grupo.tsx',
  'components/docente/grupo/en-vivo.tsx',
  'components/docente/grupo/controles-de-planilla.tsx',
  'components/docente/esqueletos.tsx',
  'components/classroom-report-parts.tsx',
  'app/(publica)/privacidad/page.tsx',
  'app/(app)/practicar/practicar-cliente.tsx',
]
const SUELTAS = /\btext-(?:xs|sm|base|lg|xl)\b|text-\[(?!15px)\d+px\]|\brounded-(?:xl|2xl)\b|\bbg-card\b|\bborder-border\b|\b(?:text|bg|border)-primary\b|\b(?:text|bg|border)-primary\/|muted-foreground/

describe('LS188 · clases sueltas fuera de estas pantallas', () => {
  for (const archivo of ARCHIVOS) {
    it(archivo, () => {
      expect(readFileSync(join(__dirname, '..', archivo), 'utf8').match(SUELTAS)).toBeNull()
    })
  }
})

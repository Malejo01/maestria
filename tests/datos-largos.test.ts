/**
 * LS398 · Un dato largo (nombre, correo, materia, tema) donde el diseño tolera crecer en alto se lee completo a 390 px: parte renglón
 * (`break-words`) o se corta a dos (`line-clamp-2`). Un `truncate` + `title` no sirve en el celular: el `title` no se ve.
 * Lo que queda con `truncate` son chips y celdas angostas, donde el texto completo sigue en el DOM para el lector de pantalla.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const fuente = (ruta: string) => readFileSync(join(__dirname, '..', ruta), 'utf8')

/** archivo → los datos que tienen que partir renglón (cada uno aparece en una etiqueta sin `truncate`). */
const DATOS: Record<string, string[]> = {
  'components/alumno/progreso/intento-del-historial.tsx': ['{intento.subject}'],
  'components/caparazon/menu-usuario.tsx': ['{nombre}', '{email}'],
  'components/docente/buscador-de-alumnos.tsx': ['{alumno.nombre}'],
  'components/docente/mis-alumnos.tsx': ['{alumno.nombre}', '{alumno.contexto}'],
  'components/docente/quitar-alumnos.tsx': ['{q.nombre}'],
  'components/sistema/aviso-item.tsx': ['{aviso.detalle}'],
  'components/teacher-quiz-review.tsx': ['{a.classroomName}'],
  'components/temario/temario-ui.tsx': ['{detalle}'],
  'components/temario/paso-materia.tsx': ['{materia}'],
  'components/temario/seccion-plan-oficial.tsx': ['{materia}'],
}

describe('LS398 · datos largos que se leen completos en el celular', () => {
  for (const [ruta, datos] of Object.entries(DATOS)) {
    for (const dato of datos) {
      it(`${ruta}: ${dato} parte renglón o se corta a dos, no se trunca a uno`, () => {
        const lineas = fuente(ruta).split('\n').filter((l) => l.includes(`>${dato}<`) && /title=/.test(l))
        expect(lineas.length, 'no se encontró la etiqueta').toBeGreaterThan(0)
        for (const l of lineas) {
          expect(l, l.trim()).not.toMatch(/\btruncate\b/)
          expect(l, l.trim()).toMatch(/break-words|break-all|line-clamp-2/)
        }
      })
    }
  }

  it('los chips que siguen con truncate llevan title y el texto completo en el DOM', () => {
    expect(fuente('components/sistema/chip-tema.tsx')).toMatch(/<span title=\{tema\} className="truncate">\{tema\}<\/span>/)
    expect(fuente('components/docente/mis-alumnos.tsx')).toMatch(/<span title=\{opcion\.texto\} className="truncate">\{opcion\.texto\}<\/span>/)
  })
})

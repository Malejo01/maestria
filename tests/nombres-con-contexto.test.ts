/**
 * LS373 · Un botón o enlace repetido en una lista (uno por tarea, grupo, alumno o pregunta) no puede llamarse solo «Borrar» o «Reabrir»:
 * un lector de pantalla que lista los controles oiría «Borrar, Borrar, Borrar». Cada uno suma de qué es con `ETIQUETAS_ACCESIBLES.conContexto`
 * (que empieza igual que el texto visible, WCAG 2.5.3).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ETIQUETAS_ACCESIBLES } from '@/lib/textos'

const leer = (ruta: string) => readFileSync(join(__dirname, '..', ruta), 'utf8')

describe('LS373 · conContexto', () => {
  it('empieza por el texto visible y nombra de qué es', () => {
    expect(ETIQUETAS_ACCESIBLES.conContexto('Reabrir', 'Matemática 3.º A')).toBe('Reabrir: Matemática 3.º A')
    expect(ETIQUETAS_ACCESIBLES.conContexto('Editar', ETIQUETAS_ACCESIBLES.deLaPregunta(2))).toBe('Editar: pregunta 2')
  })
})

/** Por lista: el archivo y los textos visibles que tienen que llevar el contexto (cada uno aparece dentro de `conContexto(`). */
const LISTAS: Record<string, string[]> = {
  'components/docente/mis-grupos.tsx': ['T.reabrir', 'T.borrar'],
  'components/docente/mis-tareas.tsx': ['BORRADOR.borrar', 'BORRADOR.seguirRevisando', 'REVISA_Y_APROBA.revisarParaMandar', 'CORREGIR_TIPOS.boton('],
  'components/docente/grupo/tareas-del-grupo.tsx': ['T.reabrir', 'T.cerrar', 'T.quitar', 'DUPLICAR_TAREA.botonGrupo', 'T0.verQuienes'],
  'components/docente/mis-alumnos.tsx': ['T.verLink'],
  'components/admin/buzon-de-reportes.tsx': ['T.abrir'],
  'components/teacher-quiz-review.tsx': ['TIPO_INCOHERENTE.editar'],
}

describe('LS373 · las listas con botones repetidos llevan contexto', () => {
  for (const [ruta, textos] of Object.entries(LISTAS)) {
    for (const texto of textos) {
      it(`${ruta}: «${texto}» va con su contexto`, () => {
        expect(leer(ruta)).toMatch(new RegExp(`conContexto\\([^\\n]*${texto.replace(/[.()]/g, '\\$&')}`))
      })
    }
  }
})

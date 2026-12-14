import { describe, expect, it } from 'vitest'
import { agruparIntentos } from './agrupar-intentos'
import type { IntentoDeAlumno } from './alumnos-docente-server'

let n = 0
const intento = (o: Partial<IntentoDeAlumno>): IntentoDeAlumno => ({
  id: ++n, tarea: 'Tarea A', tareaId: 1, materia: 'Física', temas: ['Fuerza'], correctas: 1, calificadas: 2, sinCalificar: 0,
  completadoEl: '2026-12-01T10:00:00.000Z', deTarea: true, diagnostico: false, asignacionId: 5, pistas: null, ...o,
})

describe('agruparIntentos (BM2e)', () => {
  it('junta los intentos de la misma tarea: el último manda y se cuentan', () => {
    const g = agruparIntentos([
      intento({ completadoEl: '2026-12-05T10:00:00.000Z', correctas: 2 }),
      intento({ completadoEl: '2026-12-03T10:00:00.000Z', temas: ['Fuerza', 'Masa'] }),
      intento({ tarea: 'Tarea B', tareaId: 2, asignacionId: 6, completadoEl: '2026-12-04T10:00:00.000Z' }),
    ])
    expect(g).toHaveLength(2)
    expect(g[0].cantidad).toBe(2)
    expect(g[0].ultimo.correctas).toBe(2)
    expect(g[0].temas).toEqual(['Fuerza', 'Masa'])
    expect(g[1].cantidad).toBe(1)
  })
  it('la práctica libre se junta por materia', () => {
    const libre = (o: Partial<IntentoDeAlumno>) => intento({ tarea: null, tareaId: null, asignacionId: null, deTarea: false, ...o })
    const g = agruparIntentos([libre({}), libre({}), libre({ materia: 'Química' })])
    expect(g.map((x) => x.cantidad)).toEqual([2, 1])
  })
  it('dos asignaciones de la misma tarea no se mezclan con una práctica libre', () => {
    const g = agruparIntentos([intento({}), intento({ tarea: null, tareaId: null, asignacionId: null, deTarea: false })])
    expect(g).toHaveLength(2)
  })
  it('conserva el orden: por el intento más reciente de cada grupo', () => {
    const g = agruparIntentos([intento({ tarea: 'Z', tareaId: 9, asignacionId: 9 }), intento({ tarea: 'A', tareaId: 1 })])
    expect(g.map((x) => x.ultimo.tarea)).toEqual(['Z', 'A'])
  })
})

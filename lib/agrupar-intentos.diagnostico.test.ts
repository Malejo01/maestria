import { describe, expect, it } from 'vitest'
import { agruparIntentos } from './agrupar-intentos'
import type { IntentoDeAlumno } from './alumnos-docente-server'

const libre = (id: number, diagnostico: boolean): IntentoDeAlumno => ({
  id, tarea: null, tareaId: null, materia: 'Física', temas: ['Fuerza'], correctas: 1, calificadas: 2, sinCalificar: 0,
  completadoEl: `2026-12-0${id}T10:00:00.000Z`, deTarea: false, diagnostico, asignacionId: null, pistas: null,
})

describe('EQD2.6 · un diagnóstico sin su tarea no se junta con las prácticas', () => {
  it('la misma materia da dos filas', () => {
    const grupos = agruparIntentos([libre(3, false), libre(2, true), libre(1, false)])
    expect(grupos.map((g) => [g.ultimo.diagnostico, g.cantidad])).toEqual([[false, 2], [true, 1]])
  })
})

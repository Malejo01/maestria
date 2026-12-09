import { describe, expect, it } from 'vitest'
import { INSTITUCION } from '@/lib/textos'
import { resumenDeOcultos, type CursoVisible } from './instituciones'

const c = (alumnos: number | null, entregas: number | null, temas: boolean): CursoVisible => ({
  id: 1, curso: 'C', materia: 'M', docente: 'D', tareas: 1, alumnos, entregas, conDatosOcultos: false,
  temasFlojos: temas ? { cantidad: 0, nombres: [] } : null,
})

describe('BG4 · resumen de ocultos', () => {
  it('cuenta N de M y marca más de la mitad', () => {
    const r = resumenDeOcultos([c(null, null, false), c(8, 6, true), c(null, 7, false), c(9, 9, true)])
    expect(r).toEqual({ ocultos: 5, total: 12, masDeLaMitad: false })
    expect(resumenDeOcultos([c(null, null, false), c(null, 6, false)]).masDeLaMitad).toBe(true)
    expect(resumenDeOcultos([]).masDeLaMitad).toBe(false)
  })
  it('textos', () => {
    const t = INSTITUCION.coordinacion
    expect(t.ocultosConteo(9, 12)).toBe('9 de 12 datos ocultos')
    expect(t.totalVisible).toContain('no es el total de la institución')
    expect(t.temasDetalle).toContain('5 alumnos o más')
    expect(t.temasDetalle).not.toContain('solo de los cursos que se muestran')
    expect(t.casiTodoOculto).toContain('Casi todo está oculto')
    expect(t.cursosTitulo).toBe('Cursos de la institución')
  })
})

describe('BG4 · invitaciones', () => {
  it('la frase de revocar es aparte, para mostrarla solo con invitaciones', () => {
    const p = INSTITUCION.gestion.pendientes
    expect(p.detalle).not.toContain('revocá')
    expect(p.revocarAviso).toContain('revocá su invitación')
  })
})

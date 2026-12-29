import { describe, expect, it } from 'vitest'
import { INSTITUCION } from '@/lib/textos'
import { resumenDeOcultos, type CursoVisible } from './instituciones'

const c = (alumnos: number | null, entregas: number | null, temas: boolean): CursoVisible => ({
  id: 1, curso: 'C', materia: 'M', docente: 'D', tareas: 1, alumnos, entregas, conDatosOcultos: false,
  temasFlojos: temas ? { cantidad: 0, nombres: [] } : null, enRango: {},
})

describe('BG4 · resumen de ocultos', () => {
  it('cuenta N de M y marca más de la mitad', () => {
    const r = resumenDeOcultos([c(null, null, false), c(8, 6, true), c(null, 7, false), c(9, 9, true)], true)
    expect(r).toEqual({ ocultos: 5, enRango: 0, total: 12, masDeLaMitad: false })
    expect(resumenDeOcultos([c(null, null, false), c(null, 6, false)], true).masDeLaMitad).toBe(true)
    expect(resumenDeOcultos([]).masDeLaMitad).toBe(false)
  })
  it('textos', () => {
    const t = INSTITUCION.coordinacion
    expect(t.ocultosConteo(9, 12)).toBe('9 de 12 datos ocultos')
    expect(t.totalVisibleAyuda).toContain('ni es el total del instituto')
    expect(t.enRangoConteo(4, 12)).toBe('4 de 12 datos en rango')
    expect(t.rango(0, 9)).toBe('de 0 a 9')
    expect(t.temasDetalle).toContain('Se calcula con los grupos de tareas de 5 alumnos o más. Por eso puede no coincidir con la tabla de arriba.')
    expect(t.temasDetalle).not.toContain('solo de los cursos que se muestran')
    expect(t.casiTodoOculto).toContain('Casi todo está oculto')
    expect(t.cursosTitulo).toBe('Grupos del instituto')
  })
})

describe('BJ8 · resumen con rangos', () => {
  it('lo que se muestra en rango no cuenta como oculto', () => {
    const chico: CursoVisible = { ...c(null, null, false), enRango: { alumnos: { desde: 0, hasta: 9 }, entregas: { desde: 0, hasta: 9 }, temasFlojos: { desde: 0, hasta: 9 } } }
    expect(resumenDeOcultos([chico, c(8, 6, true)], true)).toEqual({ ocultos: 0, enRango: 3, total: 6, masDeLaMitad: false })
    const mixto: CursoVisible = { ...c(null, null, false), enRango: { alumnos: { desde: 0, hasta: 9 } } }
    expect(resumenDeOcultos([mixto], true)).toMatchObject({ ocultos: 2, enRango: 1 })
  })
})

describe('BG4 · invitaciones', () => {
  it('la frase de revocar es aparte, para mostrarla solo con invitaciones', () => {
    const p = INSTITUCION.gestion.pendientes
    expect(p.detalle).not.toContain('revocá')
    expect(p.revocarAviso).toContain('revocá su invitación')
  })
})

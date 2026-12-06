import { describe, expect, it } from 'vitest'
import { lecturaParaElAlumno, puedeVerSuResultado } from './diagnostico-para-el-alumno'
import type { ResultadoDeTema } from './diagnostico-resultados'

const tema = (temaId: string, nombre: string, estado: ResultadoDeTema['estado'], bien = 1, total = 2): ResultadoDeTema => ({
  temaId, nombre, unidadId: 'u1', bien, total, estado,
})

describe('AO2 · lecturaParaElAlumno', () => {
  it('separa lo que tiene bien de lo que tiene que reforzar', () => {
    const l = lecturaParaElAlumno([tema('a', 'Fracciones', 'acerto'), tema('b', 'Ecuaciones', 'fallo')])
    expect(l.bien).toEqual([{ temaId: 'a', nombre: 'Fracciones' }])
    expect(l.aReforzar).toEqual([{ temaId: 'b', nombre: 'Ecuaciones' }])
  })

  it('no trae nota, porcentaje ni aciertos: sólo id y nombre', () => {
    const l = lecturaParaElAlumno([tema('a', 'Fracciones', 'acerto', 2, 2), tema('b', 'Ecuaciones', 'fallo', 0, 2)])
    for (const t of [...l.bien, ...l.aReforzar]) expect(Object.keys(t).sort()).toEqual(['nombre', 'temaId'])
    expect(JSON.stringify([...l.bien, ...l.aReforzar])).not.toMatch(/total|estado|unidad|%|[0-9]/)
  })

  it('un tema que no respondió no se dice ni bien ni mal', () => {
    const l = lecturaParaElAlumno([tema('a', 'Fracciones', 'no_respondio', 0, 2)])
    expect(l).toEqual({ bien: [], aReforzar: [], practicables: [] })
  })

  it('un mismo tema en dos cuestionarios: si falló en uno, es a reforzar', () => {
    const l = lecturaParaElAlumno([tema('a', 'Fracciones', 'acerto'), tema('a', 'Fracciones', 'fallo')])
    expect(l.bien).toEqual([])
    expect(l.aReforzar).toEqual([{ temaId: 'a', nombre: 'Fracciones' }])
  })

  it('los temas sin tema del programa se muestran pero no se pueden practicar', () => {
    const l = lecturaParaElAlumno([tema('sin-tema:Cosas', 'Cosas', 'fallo')])
    expect(l.aReforzar).toHaveLength(1)
    expect(l.practicables).toEqual([])
  })

  it('practicables son los ids de los temas a reforzar con tema real', () => {
    const l = lecturaParaElAlumno([tema('a', 'A', 'fallo'), tema('b', 'B', 'acerto')])
    expect(l.practicables).toEqual([{ id: 'a', name: 'A' }])
  })
})

describe('AO2 · puedeVerSuResultado', () => {
  it('sólo con el diagnóstico cerrado', () => {
    expect(puedeVerSuResultado(['abierto'])).toBe(false)
    expect(puedeVerSuResultado(['abierto', 'cerrado'])).toBe(false)
    expect(puedeVerSuResultado(['por_aprobar'])).toBe(false)
    expect(puedeVerSuResultado([])).toBe(false)
    expect(puedeVerSuResultado(['cerrado'])).toBe(true)
    expect(puedeVerSuResultado(['cerrado', 'por_aprobar'])).toBe(true)
  })
})

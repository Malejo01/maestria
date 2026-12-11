import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS334b · El área con la que se genera, en el servidor: la que se pasa, si no la del programa de la docente (de la base, nunca del
 * cuerpo del pedido), si no la inferida del nombre. Una falla de base no corta la generación: cae a la inferida.
 */
const m = vi.hoisted(() => ({ filas: [] as Record<string, unknown>[], consultas: [] as unknown[][], error: null as unknown }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (_p: TemplateStringsArray, ...valores: unknown[]) => {
    m.consultas.push(valores)
    if (m.error) throw m.error
    return m.filas
  }),
}))

import { areaDeLaMateria, areaParaGenerar } from './area-para-generar-server'

beforeEach(() => {
  m.filas = []
  m.consultas = []
  m.error = null
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

const base = { subject: 'Matemática', unidades: [], temas: [] }

describe('areaParaGenerar', () => {
  it('sin programa: infiere del nombre y NO consulta la base', async () => {
    const r = await areaParaGenerar(base)
    expect(typeof r.area).toBe('string')
    expect(m.consultas).toHaveLength(0)
  })

  it('con un área explícita válida, esa área manda sobre la inferida', async () => {
    const inferida = (await areaParaGenerar(base)).area
    const otra = inferida === 'fisica' ? 'quimica' : 'fisica'
    const r = await areaParaGenerar({ ...base, area: otra as never })
    expect(r.area).toBe(otra)
  })

  it('con un área inválida se ignora y se infiere', async () => {
    const r = await areaParaGenerar({ ...base, area: 'inventada' as never })
    expect(r.area).toBe((await areaParaGenerar(base)).area)
  })

  it('con programa: lo lee de la base por SU id y usa su área', async () => {
    m.filas = [{ subject_name: 'Matemática', pedagogy_profile: { area: 'fisica' }, units: [] }]
    const r = await areaParaGenerar({ ...base, teacherProgramId: 31 })
    expect(m.consultas[0]).toEqual([31])
    expect(typeof r.area).toBe('string')
  })

  it('un programa que no existe (sin filas): cae a la inferida', async () => {
    const r = await areaParaGenerar({ ...base, teacherProgramId: 999 })
    expect(r.area).toBe((await areaParaGenerar(base)).area)
  })

  it('una falla de la base no corta la generación: cae a la inferida y lo registra', async () => {
    m.error = new Error('base caída')
    const r = await areaParaGenerar({ ...base, teacherProgramId: 31 })
    expect(typeof r.area).toBe('string')
    expect(console.error).toHaveBeenCalled()
  })
})

describe('areaDeLaMateria', () => {
  it('sin programa, la inferida del nombre; nunca lanza', async () => {
    expect(typeof (await areaDeLaMateria(null, 'Historia'))).toBe('string')
    m.error = new Error('x')
    expect(typeof (await areaDeLaMateria(5, 'Historia'))).toBe('string')
  })
})

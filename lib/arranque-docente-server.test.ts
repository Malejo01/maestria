import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, materias } = vi.hoisted(() => ({
  materias: { total: 0 },
  sqlMock: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { leerArranque } from './arranque-docente-server'

const consulta = (fragmento: string) =>
  sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?')).find((q) => q.includes(fragmento)) ?? ''

beforeEach(() => {
  vi.clearAllMocks()
  materias.total = 0
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    // La primera consulta del arranque: cuántas materias cuentan.
    if (q.includes('FROM teacher_programs p') && q.includes("p.status = 'active'")) return [{ total: materias.total }]
    return []
  })
})

describe('leerArranque (AE3) · «Tu arranque» y las materias sin programa', () => {
  it('el paso 1 cuenta solo materias con unidades, y no las de ejemplo ni las personales', async () => {
    await leerArranque('docente')
    const q = consulta("p.status = 'active'")
    expect(q).toContain('jsonb_array_length(p.units) > 0')
    expect(q).toContain("'personal'")
    expect(q).toContain("'ejemplo'")
  })

  it('sin materias que cuenten (solo una pendiente), el arranque sigue en el paso 0', async () => {
    materias.total = 0
    const arranque = await leerArranque('docente')
    expect(arranque.hechos.programa).toBe(false)
  })

  it('con una materia con unidades, el paso 1 queda hecho', async () => {
    materias.total = 1
    const arranque = await leerArranque('docente')
    expect(arranque.hechos.programa).toBe(true)
  })
})

describe('leerArranque (EQB20.4) · desde cuándo ve la última tarea', () => {
  const conApertura = async (opens_at: string | null) => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('FROM teacher_programs p') && q.includes("p.status = 'active'")) return [{ total: 1 }]
      if (q.includes('LIMIT 1') && q.includes('c.join_code')) {
        return [{ subject_name: 'Matemática', selected_topics: [], grupo_id: 4, join_code: 'ABC234', due_at: null, opens_at }]
      }
      // Tareas armadas y mandadas: con eso el paso 3 está hecho y la lista sigue a la vista.
      if (q.includes('COUNT(*)')) return [{ total: 1 }]
      return []
    })
    return (await leerArranque('docente')).ultimaTarea
  }

  it('la consulta trae opens_at', async () => {
    await conApertura(null)
    expect(consulta('c.join_code')).toContain('a.opens_at')
  })

  it('con apertura futura', async () => {
    expect((await conApertura('2999-03-01T12:00:00+00:00'))?.desde).toBe('2999-03-01T12:00:00.000Z')
  })

  it('con apertura pasada', async () => {
    expect((await conApertura('2020-03-01T12:00:00+00:00'))?.desde).toBe('2020-03-01T12:00:00.000Z')
  })

  it('sin apertura', async () => {
    expect((await conApertura(null))?.desde).toBeNull()
  })
})

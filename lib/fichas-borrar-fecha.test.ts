import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { borrarFechaDeLaFicha } from './fichas-server'

const consultas: { texto: string; valores: unknown[] }[] = []
let propias: unknown[] = []
let falla: unknown = null

beforeEach(() => {
  vi.clearAllMocks()
  consultas.length = 0
  propias = [{ id: 1 }]
  falla = null
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?')
    consultas.push({ texto, valores })
    if (texto.includes('UPDATE fichas_alumno')) {
      if (falla) throw falla
      return propias
    }
    return []
  })
})

const limpiezas = () => consultas.filter((c) => c.texto.includes('UPDATE fichas_alumno'))

describe('EQC8.1 · borrarFechaDeLaFicha', () => {
  it('limpia sólo la fecha de la ficha de ESA docente y ESE alumno', async () => {
    await borrarFechaDeLaFicha('docente', { userId: 'beto' })
    expect(limpiezas()).toHaveLength(1)
    const [{ texto, valores }] = limpiezas()
    expect(texto).toMatch(/SET fecha_examen = NULL/)
    expect(texto).toMatch(/teacher_id = \?/)
    expect(texto).toMatch(/user_id = \?/)
    expect(valores).toEqual(['docente', 'beto'])
  })

  it('a quien todavía no entró, por su invitación y su docente', async () => {
    await borrarFechaDeLaFicha('docente', { invitacionId: 7 })
    const [{ texto, valores }] = limpiezas()
    expect(texto).toMatch(/invitation_id = \?/)
    expect(valores).toEqual(['docente', 7])
  })

  it.each(['42P01', '42703'])('sin la tabla o la columna (%s) no falla', async (code) => {
    falla = Object.assign(new Error('falta'), { code })
    await expect(borrarFechaDeLaFicha('docente', { userId: 'beto' })).resolves.toBeUndefined()
  })

  it('cualquier otro error de la base sube', async () => {
    falla = Object.assign(new Error('caída'), { code: '08006' })
    await expect(borrarFechaDeLaFicha('docente', { userId: 'beto' })).rejects.toThrow('caída')
  })
})

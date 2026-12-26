import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { borrarFechaDeLaFicha } from './fichas-server'

const consultas: { texto: string; valores: unknown[] }[] = []
let propias: unknown[] = []
let deInvitacion: unknown[] = []
let grupos: unknown[] = []
let falla: unknown = null

beforeEach(() => {
  vi.clearAllMocks()
  consultas.length = 0
  propias = [{ id: 1, materia_id: null }]
  deInvitacion = [{ id: 2, materia_id: null }]
  grupos = []
  falla = null
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?')
    consultas.push({ texto, valores })
    if (texto.includes('fichas_alumno')) {
      if (falla) throw falla
      return texto.includes('invitation_id = ?') ? deInvitacion : propias
    }
    if (texto.includes('teacher_program_id')) return grupos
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
        expect(valores).toEqual([1, 'docente'])
    expect(consultas[0].valores).toEqual(['docente', 'beto'])
  })

  it('a quien todavía no entró, por su invitación y su docente', async () => {
    await borrarFechaDeLaFicha('docente', { invitacionId: 7 })
    const [{ texto, valores }] = limpiezas()
    expect(texto).toMatch(/teacher_id = \?/)
    expect(valores).toEqual([2, 'docente'])
    expect(consultas[0].valores).toEqual(['docente', 7])
  })

  it.each(['42P01', '42703'])('sin la tabla o la columna (%s) no falla', async (code) => {
    falla = Object.assign(new Error('falta'), { code })
    await expect(borrarFechaDeLaFicha('docente', { userId: 'beto' })).resolves.toBe(true)
  })

  it('cualquier otro error de la base sube', async () => {
    falla = Object.assign(new Error('caída'), { code: '08006' })
    await expect(borrarFechaDeLaFicha('docente', { userId: 'beto' })).rejects.toThrow('caída')
  })
})

describe('EQC8.1 · la fecha de la ficha vale para la materia de la ficha', () => {
  const DOS = [{ id: 9, materia_id: 100 }, { id: 10, materia_id: 200 }]

  it('borrar la fecha de Física no borra la de Matemática', async () => {
    propias = [{ id: 1, materia_id: 100 }]
    grupos = DOS
    await expect(borrarFechaDeLaFicha('docente', { userId: 'beto' }, 10)).resolves.toBe(false)
    expect(limpiezas()).toHaveLength(0)
  })

  it('la del grupo de la materia de la ficha, sí', async () => {
    propias = [{ id: 1, materia_id: 100 }]
    grupos = DOS
    await expect(borrarFechaDeLaFicha('docente', { userId: 'beto' }, 9)).resolves.toBe(true)
    expect(limpiezas()).toHaveLength(1)
  })

  it('con un solo grupo, siempre', async () => {
    propias = [{ id: 1, materia_id: 100 }]
    grupos = [{ id: 10, materia_id: 200 }]
    await borrarFechaDeLaFicha('docente', { userId: 'beto' }, 10)
    expect(limpiezas()).toHaveLength(1)
  })
})

describe('EQC8.1 · la materia de la ficha no es la de ningún grupo', () => {
  it('se borra desde cualquiera: si no, no habría forma', async () => {
    propias = [{ id: 1, materia_id: 300 }]
    grupos = [{ id: 9, materia_id: 100 }, { id: 10, materia_id: 200 }]
    await expect(borrarFechaDeLaFicha('docente', { userId: 'beto' }, 10)).resolves.toBe(true)
    expect(limpiezas()).toHaveLength(1)
  })
})

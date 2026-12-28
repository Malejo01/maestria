import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, con052 } = vi.hoisted(() => ({ sqlMock: vi.fn(), con052: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: con052 }))

import { leerMandadas } from './mandadas-server'

const consulta = () => {
  const [partes, ...valores] = sqlMock.mock.calls[0] as [TemplateStringsArray, ...unknown[]]
  return { texto: partes.join('?'), valores }
}

beforeEach(() => {
  vi.clearAllMocks()
  sqlMock.mockResolvedValue([])
})

describe.each([true, false])('leerMandadas por id (052: %s)', (hay) => {
  beforeEach(() => con052.mockResolvedValue(hay))

  it('C496 · con id filtra esa tarea en la consulta, con la misma regla', async () => {
    await leerMandadas('doc', 5)
    const { texto, valores } = consulta()
    expect(texto).toContain('a.teacher_quiz_id = ?::int')
    expect(valores).toEqual(['doc', 'doc', 5, 5, expect.any(Number)])
    expect(texto).toContain("c.status = 'open'")
  })

  it('sin id lee todas, diagnósticos incluidos (no filtra por tipo)', async () => {
    await leerMandadas('doc')
    const { texto, valores } = consulta()
    expect(valores).toEqual(['doc', 'doc', null, null, expect.any(Number)])
    expect(texto).not.toContain('tipo')
  })
})

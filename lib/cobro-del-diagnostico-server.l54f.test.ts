import { describe, expect, it, vi } from 'vitest'

/** L54 · Dos diagnósticos de la misma cuenta, en dos materias activas y con la misma hora, son dos usos: guardar no muda ninguno. */
const transaction = vi.fn(async () => [[], [{ id: 1 }]] as unknown[][])
vi.mock('@/lib/db', () => ({
  sql: Object.assign((strings: TemplateStringsArray, ...valores: unknown[]) => ({ texto: strings.join('?').replace(/\s+/g, ' ').trim(), valores }), {
    transaction: (...a: unknown[]) => transaction(...(a as [])),
  }),
}))

import { cobrarDiagnosticoUnaVez } from './cobro-del-diagnostico-server'

describe('cobrarDiagnosticoUnaVez · dos materias activas en la misma hora', () => {
  it('cobra las dos, cada una mirando solo su materia', async () => {
    const hora = 1_700_000_000_000
    expect(await cobrarDiagnosticoUnaVez('u1', 7, hora)).toBe(true)
    expect(await cobrarDiagnosticoUnaVez('u1', 8, hora)).toBe(true)
    const llamadas = (transaction.mock.calls as unknown as { texto: string; valores: unknown[] }[][][]).map((c) => c[0])
    for (const [i, materia] of [7, 8].entries()) {
      const [candado, insert] = llamadas[i]
      expect(candado.valores).toEqual([`uso-diagnostico:u1:${materia}`])
      expect(insert.texto).toContain('AND program_id = ?::int')
      expect(insert.texto).not.toContain('UPDATE')
      expect(insert.valores).toEqual(['u1', materia, hora, 'u1', materia, hora])
    }
  })
})

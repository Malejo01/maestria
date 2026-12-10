import { describe, expect, it, vi } from 'vitest'

const llamadas: { texto: string; valores: unknown[] }[] = []
vi.mock('@/lib/db', () => ({
  sql: (partes: TemplateStringsArray, ...valores: unknown[]) => {
    llamadas.push({ texto: partes.join('?'), valores })
    return Promise.resolve([{ id: 1 }])
  },
}))

import { archivarMateria } from './autodidacta-server'

describe('archivarMateria (BK3)', () => {
  it('es idempotente: el UPDATE no exige el estado de origen y sigue atado al dueño', async () => {
    expect(await archivarMateria('u1', 5, true)).toEqual({ archivada: true })
    const { texto, valores } = llamadas[0]
    expect(texto).toContain("status IN ('active', 'archived')")
    expect(texto).toContain('user_id =')
    expect(texto).toContain('personal = TRUE')
    expect(valores).toContain('archived')
  })
})

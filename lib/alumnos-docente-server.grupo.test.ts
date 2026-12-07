import { beforeEach, describe, expect, it, vi } from 'vitest'

/** AT3 · Los invitados de UN grupo se leen acotando por grupo en SQL, no leyendo todos y filtrando. */
const { consultas } = vi.hoisted(() => ({ consultas: [] as { texto: string; valores: unknown[] }[] }))
vi.mock('@/lib/db', () => ({
  sql: async (strings: TemplateStringsArray, ...valores: unknown[]) => {
    consultas.push({ texto: strings.join('?'), valores })
    return []
  },
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { invitadosSinEntrarDelGrupo, invitadosSinEntrarPorGrupo } from './alumnos-docente-server'

beforeEach(() => {
  consultas.length = 0
})

describe('invitadosSinEntrarDelGrupo', () => {
  it('miembros, invitaciones y quitados se acotan al grupo en SQL', async () => {
    await invitadosSinEntrarDelGrupo('docente', 4)
    expect(consultas).toHaveLength(3)
    for (const c of consultas) {
      expect(c.texto).toContain('c.id = ')
      expect(c.valores).toContain(4)
    }
  })

  it('por grupo, con los miembros ya leídos: no los vuelve a pedir', async () => {
    await invitadosSinEntrarPorGrupo('docente', { miembros: [] })
    // Sólo invitaciones y quitados.
    expect(consultas).toHaveLength(2)
    expect(consultas.every((c) => !c.texto.includes("m.status = 'active'"))).toBe(true)
  })
})

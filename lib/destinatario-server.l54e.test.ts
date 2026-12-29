import { describe, expect, it, vi } from 'vitest'

/** L54 · Los usos (cuántas veces se cobró) siguen a la materia cuando la de la invitada queda archivada: no se cobra otra vez. */
vi.mock('@/lib/db', () => ({ sql: (strings: TemplateStringsArray, ...valores: unknown[]) => ({ texto: strings.join('?').replace(/\s+/g, ' ').trim(), valores }) }))

import { consultasDelTraspasoDeInvitado } from './destinatario-server'

type Sentencia = { texto: string; valores: unknown[] }
const sentencias = (la079: boolean) =>
  consultasDelTraspasoDeInvitado('invitada-1', 'cuenta-1', { la052: false, la076: true, la079, la028: false, la080: false, la082: false }) as unknown as Sentencia[]

describe('consultasDelTraspasoDeInvitado · los usos de la materia que se archiva', () => {
  it.each([true, false])('pasan a la materia de la cuenta antes de archivar (079: %s)', (la079) => {
    const todas = sentencias(la079)
    const muda = todas.findIndex((s) => /UPDATE autodidacta_usos u SET program_id = e\.id/.test(s.texto))
    const archiva = todas.findIndex((s) => /SET status = 'archived'/.test(s.texto))
    expect(muda).toBeGreaterThanOrEqual(0)
    expect(muda).toBeLessThan(archiva)
    expect(todas[muda].texto).toContain('e.programa_compartido_id = g.programa_compartido_id')
    expect(todas[muda].valores).toEqual(['invitada-1', 'invitada-1', 'cuenta-1'])
  })

  it('solo los de diagnóstico: los de práctica y simulacro no cambian de materia (el cupo queda como antes)', () => {
    const muda = sentencias(true).find((s) => /UPDATE autodidacta_usos u SET program_id/.test(s.texto))!
    expect(muda.texto).toContain("WHERE u.user_id = ? AND u.tipo = 'diagnostico' AND u.program_id = g.id")
  })

  it('no duplica: si la cuenta ya tiene un uso igual (materia, tipo y hora), ese no se mueve', () => {
    const muda = sentencias(true).find((s) => /UPDATE autodidacta_usos u SET program_id/.test(s.texto))!
    expect(muda.texto).toMatch(/NOT EXISTS \( SELECT 1 FROM autodidacta_usos x WHERE x\.user_id = e\.user_id AND x\.program_id = e\.id AND x\.tipo = u\.tipo AND x\.creado_el = u\.creado_el \)/)
  })
})

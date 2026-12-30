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
    expect(todas[muda].valores).toEqual(['invitada-1', expect.stringMatching(/T00:00:00-03:00$/), 'invitada-1', 'cuenta-1', 'invitada-1', 'cuenta-1'])
  })

  it('los de diagnóstico y, de práctica y simulacro, solo los de hoy (L59, K4)', () => {
    const muda = sentencias(true).find((s) => /UPDATE autodidacta_usos u SET program_id/.test(s.texto))!
    expect(muda.texto).toContain("WHERE u.user_id = ? AND (u.tipo = 'diagnostico' OR u.creado_el >= ?::timestamptz) AND u.program_id = g.id")
  })

  it('también el de una materia de la invitada ya ARCHIVADA (la unión de dos invitadas), sin salir de sus condiciones', () => {
    const muda = sentencias(true).find((s) => /UPDATE autodidacta_usos u SET program_id/.test(s.texto))!
    expect(muda.texto).not.toContain('g.status')
    expect(muda.texto).toContain("u.tipo = 'diagnostico'")
    expect(muda.texto).toContain('AND g.user_id = ? AND g.personal = TRUE AND g.programa_compartido_id IS NOT NULL')
    expect(muda.texto).toContain("e.status = 'active' AND e.programa_compartido_id = g.programa_compartido_id")
    expect(muda.texto).toContain('NOT EXISTS')
  })

  it('si la cuenta no tiene el programa, el cobro va a la activa de la invitada, que pasa a la cuenta', () => {
    const muda = sentencias(true).find((s) => /UPDATE autodidacta_usos u SET program_id/.test(s.texto))!
    expect(muda.texto).toContain('AND e.id <> g.id')
    expect(muda.texto).toMatch(/\(e\.user_id = \? OR \(e\.user_id = \? AND NOT EXISTS \( SELECT 1 FROM teacher_programs y WHERE y\.user_id = \? AND y\.personal = TRUE/)
  })

  it('no duplica: si la cuenta ya tiene un uso igual (materia, tipo y hora), ese no se mueve', () => {
    const muda = sentencias(true).find((s) => /UPDATE autodidacta_usos u SET program_id/.test(s.texto))!
    expect(muda.texto).toMatch(/NOT EXISTS \( SELECT 1 FROM autodidacta_usos x WHERE x\.user_id = e\.user_id AND x\.program_id = e\.id AND x\.tipo = u\.tipo AND x\.creado_el = u\.creado_el \)/)
  })
})

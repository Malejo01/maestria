import { describe, expect, it, vi } from 'vitest'

/** C667 · Los resultados de la materia repetida no se quedan en la archivada: ni al unir dos invitadas ni al entrar con la cuenta. */
vi.mock('@/lib/db', () => ({ sql: (strings: TemplateStringsArray, ...valores: unknown[]) => ({ texto: strings.join('?').replace(/\s+/g, ' ').trim(), valores }) }))

import { consultasDelTraspasoDeInvitado } from './destinatario-server'
import { consultasDeUnion } from './links-personales-server'

type Sentencia = { texto: string; valores: unknown[] }
const MUDA = /^UPDATE autodidacta_resultados r SET program_id = e\.id, movido_de = g\.id/
const union = (extra: { conMovidoDe?: boolean; conMateriasPersonales?: boolean } = {}) =>
  consultasDeUnion('vieja', 'nueva', { opcionales: new Set(['autodidacta_resultados']), conLa052: false, conLa028: false, conMateriasPersonales: true, conMovidoDe: true, ...extra }) as unknown as Sentencia[]

describe('C667 · al unir dos invitadas', () => {
  it('pasa los resultados de la repetida a la activa de la que queda, antes de archivar y de cambiar la dueña', () => {
    const todas = union()
    const muda = todas.findIndex((s) => MUDA.test(s.texto))
    expect(muda).toBeGreaterThan(0)
    expect(muda).toBeLessThan(todas.findIndex((s) => /SET status = 'archived'/.test(s.texto)))
    expect(muda).toBeLessThan(todas.findIndex((s) => /^UPDATE autodidacta_resultados SET user_id/.test(s.texto)))
    const { texto, valores } = todas[muda]
    expect(texto).toContain('r.user_id = ? AND r.program_id = g.id')
    expect(texto).toContain('g.user_id = ? AND g.personal = TRUE AND g.programa_compartido_id IS NOT NULL')
    expect(texto).toContain("e.user_id = ? AND e.personal = TRUE AND e.status = 'active' AND e.programa_compartido_id = g.programa_compartido_id")
    expect(texto).toContain('u.claimed_by_user_id = ?')
    expect(valores).toEqual(['nueva', 'nueva', 'vieja', 'nueva', 'vieja'])
  })

  it.each([{ conMovidoDe: false }, { conMateriasPersonales: false }])('sin la 079 o sin materias personales no muda nada (%o)', (sin) => {
    expect(union(sin).some((s) => MUDA.test(s.texto))).toBe(false)
  })
})

describe('C667 · al entrar con la cuenta, para las uniones ya hechas', () => {
  const muda = (consultasDelTraspasoDeInvitado('invitada', 'cuenta', { la052: false, la076: true, la079: true, la028: false, la080: false, la082: false }) as unknown as Sentencia[]).find((s) => MUDA.test(s.texto))!

  it('también muda los de una materia archivada de la invitada, a la activa de la cuenta o, si no tiene, a la activa de ella', () => {
    expect(muda.texto).not.toContain('g.status')
    expect(muda.texto).toContain('AND e.id <> g.id')
    expect(muda.texto).toMatch(/\(e\.user_id = \? OR \(e\.user_id = \? AND NOT EXISTS \( SELECT 1 FROM teacher_programs y WHERE y\.user_id = \? AND y\.personal = TRUE/)
    expect(muda.valores).toEqual(['invitada', 'invitada', 'cuenta', 'invitada', 'cuenta'])
  })
})

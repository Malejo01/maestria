import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L54 · La invitada A empieza el diagnóstico, la docente la une a B y después B entra con su cuenta: el cobro de A sigue valiendo. */
const m = vi.hoisted(() => ({ unidos: {} as Record<string, string>, textos: [] as string[] }))
vi.mock('@/lib/db', () => ({
  sql: async (strings: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = strings.join('?').replace(/\s+/g, ' ')
    m.textos.push(texto)
    // Sin recursión, la base solo devuelve a quien la cuenta reclamó directamente.
    const cuenta = valores[0] as string
    const directos = Object.keys(m.unidos).filter((g) => m.unidos[g] === cuenta)
    const todos = /WITH RECURSIVE/.test(texto) ? Object.keys(m.unidos).filter((g) => directos.includes(g) || directos.includes(m.unidos[g])) : directos
    return todos.map((invitado) => ({ invitado, materia: 7 }))
  },
}))

import { cobroEsValido, firmarCobro } from './cobro-del-diagnostico-server'

beforeEach(() => {
  process.env.AUTH_SECRET ||= 'secreto-de-prueba'
  m.unidos = { guest_a: 'guest_b', guest_b: 'cuenta1' }
  m.textos = []
})

describe('L54 · cobroEsValido con invitados unidos', () => {
  it('A -> B -> cuenta: vale el cobro firmado para A', async () => {
    expect(await cobroEsValido('cuenta1', 7, await firmarCobro('guest_a', 7))).toBe(true)
  })
  it('de otra cadena no vale', async () => {
    expect(await cobroEsValido('cuenta2', 7, await firmarCobro('guest_a', 7))).toBe(false)
  })
  it('la cadena es solo de invitados y tiene tope', async () => {
    await cobroEsValido('cuenta1', 7, await firmarCobro('guest_a', 7))
    const [texto] = m.textos
    expect(texto.match(/is_guest = TRUE/g)).toHaveLength(2)
    expect(texto).toMatch(/nivel < \?|nivel < 5/)
  })
})

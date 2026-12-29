// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L53-r2 · Un diagnóstico empezado como invitado pasa a la cuenta y se puede guardar (el cobro está firmado con el invitado). */
const m = vi.hoisted(() => ({ filas: [] as { invitado: string; materia: number }[], sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/viewer-cliente', () => ({ olvidarViewer: vi.fn() }))

import { cobroEsValido, firmarCobro } from './cobro-del-diagnostico-server'
import { moverBorradoresDelInvitado } from './traspaso-invitado'

beforeEach(() => {
  process.env.AUTH_SECRET ||= 'secreto-de-prueba'
  window.localStorage.clear()
  m.filas = []
  m.sql.mockReset().mockImplementation(async () => m.filas)
})

describe('L53-r2 · el cobro de un invitado ya reclamado', () => {
  it('traspaso con un borrador de diagnóstico: el cobro del borrador movido vale para la cuenta, en la materia de la cuenta', async () => {
    const cobro = await firmarCobro('guest_a', 12)
    window.localStorage.setItem('maestria:borrador:guest_a:materia-12', JSON.stringify({ id: 'materia-12', actualizadoEl: new Date().toISOString(), config: { subject: 'autodidacta-12', autodidacta: { programId: 12, tipo: 'diagnostico', cobro } } }))
    moverBorradoresDelInvitado({ claimed: true, borradores: { de: ['guest_a'], a: 'cuenta1', materias: { '12': 7 } } })
    const movido = JSON.parse(window.localStorage.getItem('maestria:borrador:cuenta1:materia-7') as string)
    expect(movido.config.autodidacta.programId).toBe(7)
    // La base dice que guest_a lo reclamó cuenta1 y que la materia 12 era la misma que la 7.
    m.filas = [{ invitado: 'guest_a', materia: 7 }, { invitado: 'guest_a', materia: 12 }]
    expect(await cobroEsValido('cuenta1', 7, movido.config.autodidacta.cobro)).toBe(true)
  })

  it('sin invitado reclamado por la cuenta, el cobro ajeno no vale', async () => {
    const cobro = await firmarCobro('guest_a', 7)
    expect(await cobroEsValido('cuenta2', 7, cobro)).toBe(false)
  })

  it('un cobro de la cuenta se valida sin consultar la base', async () => {
    const cobro = await firmarCobro('cuenta1', 7)
    expect(await cobroEsValido('cuenta1', 7, cobro)).toBe(true)
    expect(m.sql).not.toHaveBeenCalled()
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { filas } = vi.hoisted(() => ({
  filas: { usuario: [] as unknown[], hito: [] as unknown[], consultas: 0 },
}))
vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray) => {
    filas.consultas++
    return partes.join('').includes('hitos_docente') ? filas.hito : filas.usuario
  },
}))

const { consiente } = vi.hoisted(() => ({ consiente: { valor: true, llamadas: 0 } }))
vi.mock('@/lib/hitos-valvulas', () => ({
  consintioMeta: async () => {
    consiente.llamadas++
    return consiente.valor
  },
}))

import { capiPrendida, enviarEventoDeHito } from './meta-capi-hitos'

const DOCENTE = [{ email: 'docente.ficticia@example.com', role: 'DOCENTE', is_guest: false }]

beforeEach(() => {
  filas.usuario = DOCENTE
  filas.hito = [{ ya: 1 }]
  filas.consultas = 0
  consiente.valor = true
  consiente.llamadas = 0
  vi.stubEnv('ADMIN_EMAILS', 'admin@example.com')
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

const prender = () => {
  vi.stubEnv('META_PIXEL_ID', '123456789')
  vi.stubEnv('META_CAPI_TOKEN', 'token-ficticio')
}
const ok = () => vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }))

describe('meta-capi-hitos (AW3b)', () => {
  it('sin variables: ni una consulta ni un fetch', async () => {
    const f = ok()
    expect(capiPrendida()).toBe(false)
    await enviarEventoDeHito({ userId: 'u1', evento: 'StartTrial', hito: 'activado' })
    expect(filas.consultas).toBe(0)
    expect(consiente.llamadas).toBe(0)
    expect(f).not.toHaveBeenCalled()
  })

  it('con una sola de las dos variables tampoco', async () => {
    vi.stubEnv('META_PIXEL_ID', '123456789')
    const f = ok()
    await enviarEventoDeHito({ userId: 'u1', evento: 'StartTrial', hito: 'activado' })
    expect(filas.consultas).toBe(0)
    expect(f).not.toHaveBeenCalled()
  })

  it('con variables, un docente: manda el evento con event_id del hito', async () => {
    prender()
    const f = ok()
    await enviarEventoDeHito({ userId: 'u1', evento: 'Purchase', hito: 'primer_pago', valor: 1500, moneda: 'ARS' })
    expect(f).toHaveBeenCalledTimes(1)
    const e = JSON.parse((f.mock.calls[0][1] as RequestInit).body as string).data[0]
    expect(e).toMatchObject({ event_name: 'Purchase', event_id: 'primer_pago-u1', custom_data: { value: 1500, currency: 'ARS' } })
  })

  it('un alumno, un invitado o un admin nunca disparan nada', async () => {
    prender()
    const f = ok()
    for (const u of [
      { email: 'alumna.ficticia@example.com', role: 'ALUMNO', is_guest: false },
      { email: 'x@example.com', role: null, is_guest: false },
      { email: 'invitado@example.com', role: 'DOCENTE', is_guest: true },
      { email: 'admin@example.com', role: 'DOCENTE', is_guest: false },
    ]) {
      filas.usuario = [u]
      await enviarEventoDeHito({ userId: 'u1', evento: 'StartTrial', hito: 'activado' })
    }
    expect(f).not.toHaveBeenCalled()
  })

  it('BU1 · un alumno o un invitado que paga no dispara Purchase (ni el primer pago ni ninguno)', async () => {
    prender()
    const f = ok()
    for (const u of [
      { email: 'alumna.ficticia@example.com', role: 'ALUMNO', is_guest: false },
      { email: 'alumna.ficticia@example.com', role: null, is_guest: false },
      { email: null, role: 'ALUMNO', is_guest: true },
      { email: 'invitada@example.com', role: 'DOCENTE', is_guest: true },
    ]) {
      filas.usuario = [u]
      await enviarEventoDeHito({ userId: 'u1', evento: 'Purchase', hito: 'primer_pago', valor: 1500, moneda: 'ARS' })
    }
    expect(f).not.toHaveBeenCalled()
  })

  it('si rechazó las cookies no se manda nada', async () => {
    prender()
    consiente.valor = false
    const f = ok()
    await enviarEventoDeHito({ userId: 'u1', evento: 'Purchase', hito: 'primer_pago', valor: 10 })
    expect(consiente.llamadas).toBe(1)
    expect(f).not.toHaveBeenCalled()
  })

  it('el registro exige la fila del hito', async () => {
    prender()
    const f = ok()
    filas.hito = []
    await enviarEventoDeHito({ userId: 'u1', evento: 'CompleteRegistration', hito: 'registro', exigirFila: true })
    expect(f).not.toHaveBeenCalled()
    filas.hito = [{ ya: 1 }]
    await enviarEventoDeHito({ userId: 'u1', evento: 'CompleteRegistration', hito: 'registro', exigirFila: true })
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('nunca tira, ni con la base ni con Meta caídas', async () => {
    prender()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('caído'))
    await expect(enviarEventoDeHito({ userId: 'u1', evento: 'StartTrial', hito: 'activado' })).resolves.toBeUndefined()
  })
})

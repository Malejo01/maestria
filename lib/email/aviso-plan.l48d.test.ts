import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L48-7 (J4) · El tipo 'aviso_plan': solo lo frena la baja general, y sin la 085 (CHECK) no sale ni falla. */
const m = vi.hoisted(() => ({ reservar: vi.fn(), cerrar: vi.fn(), prefs: vi.fn(), captura: vi.fn() }))
vi.mock('@/lib/email/registro-server', () => ({ reservarEnvio: m.reservar, cerrarEnvio: m.cerrar }))
vi.mock('@/lib/email/preferencias-server', () => ({ leerPreferencias: m.prefs, tieneLa054: async () => true }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => [{ email: 'delivered@resend.dev', name: 'Docente Prueba', verificado: true, google: false, ejemplo: false }]) }))
vi.mock('@/lib/entorno-de-la-base', () => ({ entornoDeLaBase: async () => 'staging' }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))

import { leerBaja } from '@/lib/email/baja'
import { enviarMailAlDocente } from '@/lib/email/enviar-server'
import { PREFERENCIAS_POR_DEFECTO, preferenciaDe, quiereRecibir } from '@/lib/email/tipos'

const ENV = { MAESTRIA_MAILS_ACTIVOS: '1', AUTH_RESEND_KEY: 'clave-de-prueba', AUTH_EMAIL_FROM: 'a@ejemplo.test' }
const fetchFn = vi.fn(async () => new Response(JSON.stringify({ id: 'r1' }), { status: 200 })) as unknown as typeof fetch
let link = ''
const enviar = () =>
  enviarMailAlDocente(
    { userId: 'eqa-l48d-1', tipo: 'aviso_plan', clave: 'instituto-al-plan', armar: ({ urlDeBaja }) => ((link = urlDeBaja), { asunto: 'a', texto: 't', html: 'h' } as never) },
    { env: ENV, fetchFn },
  )

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('AUTH_SECRET', 'secreto-de-prueba-l48d-suficientemente-largo')
  m.prefs.mockResolvedValue(PREFERENCIAS_POR_DEFECTO)
  m.reservar.mockResolvedValue(1)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

describe('aviso_plan', () => {
  it('llega aunque haya apagado todos los interruptores; la baja general lo frena', () => {
    const apagados = { bienvenida: false, semanal: false, practico: false, bajaTotalEl: null }
    expect(quiereRecibir(apagados, 'aviso_plan')).toBe('si')
    expect(quiereRecibir({ ...apagados, bajaTotalEl: '2027-03-01T00:00:00Z' }, 'aviso_plan')).toBe('baja_total')
    expect(preferenciaDe('aviso_plan')).toBe('todo')
  })
  it('su link de baja es la baja general', async () => {
    expect((await enviar()).estado).toBe('enviado')
    expect(leerBaja(new URL(link).searchParams.get('t'))).toMatchObject({ ok: true, tipo: 'todo' })
  })
  it('sin la 085 el INSERT da 23514: no manda ni falla, y al otro día vuelve a probar', async () => {
    m.reservar.mockRejectedValueOnce(Object.assign(new Error('check'), { code: '23514' }))
    expect(await enviar()).toEqual({ estado: 'omitido', motivo: 'sin_migracion' })
    expect(fetchFn).not.toHaveBeenCalled()
    expect(m.captura).not.toHaveBeenCalled()
    expect((await enviar()).estado).toBe('enviado')
  })
  it('otro error al reservar sigue siendo un error', async () => {
    m.reservar.mockRejectedValueOnce(Object.assign(new Error('caída'), { code: '08006' }))
    expect((await enviar()).estado).toBe('error')
    expect(fetchFn).not.toHaveBeenCalled()
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'

/** La puerta de los mails, sobre una base y un Resend simulados. Nada sale de verdad. */
const m = vi.hoisted(() => ({
  consultas: [] as { texto: string; valores: unknown[] }[],
  tablas: true,
  prefs: [] as Record<string, unknown>[],
  docente: { email: 'ana@escuela.test', name: 'Ana López', verificado: true, google: false, ejemplo: false } as Record<string, unknown> | null,
  entorno: 'production' as string | null,
  reserva: [{ id: 7 }] as { id: number }[],
}))

vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?').replace(/\s+/g, ' ').trim()
    m.consultas.push({ texto, valores })
    if (texto.includes('to_regclass')) return [m.tablas ? { preferencias: 'mails_preferencias', enviados: 'mails_enviados' } : { preferencias: null, enviados: null }]
    if (texto.includes('FROM mails_preferencias')) return m.prefs
    if (texto.includes('deployment_env')) return m.entorno ? [{ environment: m.entorno }] : []
    if (texto.includes('FROM users u')) return m.docente ? [m.docente] : []
    if (texto.includes('INSERT INTO mails_enviados')) return m.reserva
    return []
  }),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { enviarMailAlDocente, type PedidoDeMail } from '@/lib/email/enviar-server'
import { olvidarLa054 } from '@/lib/email/preferencias-server'
import { armarMail } from '@/lib/email/plantillas'

const ENV_BASE = {
  MAESTRIA_MAILS_ACTIVOS: '1',
  AUTH_RESEND_KEY: 're_clave_de_prueba',
  AUTH_EMAIL_FROM: 'MaestrIA <maestria@ingest.test>',
  NODE_ENV: 'production',
  AUTH_SECRET: 'secreto-de-prueba',
}

const pedido = (extra: Partial<PedidoDeMail> = {}): PedidoDeMail => ({
  userId: 'doc-1',
  tipo: 'bienvenida_1',
  clave: 'unico',
  armar: ({ nombre, urlDeBaja }) => armarMail({ tipo: 'bienvenida_1', nombre, urlDelBoton: 'https://ejemplo.test/teacher' }, { urlDeBaja }),
  ...extra,
})

const respuestaOk = () => vi.fn(async () => new Response(JSON.stringify({ id: 'resend-123' }), { status: 200 }))
const escrituras = () => m.consultas.filter((c) => /INSERT INTO mails_enviados|UPDATE mails_enviados/.test(c.texto))

beforeEach(() => {
  m.consultas.length = 0
  m.tablas = true
  m.prefs = []
  m.docente = { email: 'ana@escuela.test', name: 'Ana López', verificado: true, google: false, ejemplo: false }
  m.entorno = 'production'
  m.reserva = [{ id: 7 }]
  olvidarLa054()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

describe('enviarMailAlDocente: los ocho pasos', () => {
  it('con todo en orden manda, con List-Unsubscribe de un clic, y lo anota', async () => {
    const fetchFn = respuestaOk()
    const r = await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn })
    expect(r).toEqual({ estado: 'enviado', resendId: 'resend-123' })
    expect(fetchFn).toHaveBeenCalledTimes(1)
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, { body: string; headers: Record<string, string> }]
    expect(url).toBe('https://api.resend.com/emails')
    const cuerpo = JSON.parse(init.body)
    expect(cuerpo.to).toEqual(['ana@escuela.test'])
    expect(cuerpo.text).toContain('No quiero recibir estos mails')
    expect(cuerpo.html).toContain('<a ')
    expect(cuerpo.headers['List-Unsubscribe']).toMatch(/^<https:\/\/.+\/api\/avisos-mail\/baja\?t=.+>$/)
    expect(cuerpo.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    const cierre = escrituras().find((c) => c.texto.startsWith('UPDATE'))
    expect(cierre?.valores).toContain('enviado')
    expect(cierre?.valores).toContain('resend-123')
  })

  it('1 · sin MAESTRIA_MAILS_ACTIVOS: omitido, sin tocar la base ni Resend', async () => {
    const fetchFn = respuestaOk()
    for (const valor of [undefined, '0', 'true']) {
      const r = await enviarMailAlDocente(pedido(), { env: { ...ENV_BASE, MAESTRIA_MAILS_ACTIVOS: valor }, fetchFn })
      expect(r).toEqual({ estado: 'omitido', motivo: 'apagado' })
    }
    expect(fetchFn).not.toHaveBeenCalled()
    expect(m.consultas).toHaveLength(0)
  })

  it('2 · sin AUTH_RESEND_KEY o sin AUTH_EMAIL_FROM: omitido', async () => {
    const fetchFn = respuestaOk()
    expect(await enviarMailAlDocente(pedido(), { env: { ...ENV_BASE, AUTH_RESEND_KEY: undefined }, fetchFn })).toEqual({ estado: 'omitido', motivo: 'sin_resend' })
    expect(await enviarMailAlDocente(pedido(), { env: { ...ENV_BASE, AUTH_EMAIL_FROM: '' }, fetchFn })).toEqual({ estado: 'omitido', motivo: 'sin_resend' })
    expect(fetchFn).not.toHaveBeenCalled()
    expect(escrituras()).toHaveLength(0)
  })

  it('3 · sin la migración 054: omitido y no se registra nada', async () => {
    m.tablas = false
    const fetchFn = respuestaOk()
    expect(await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn })).toEqual({ estado: 'omitido', motivo: 'sin_migracion' })
    expect(fetchFn).not.toHaveBeenCalled()
    expect(escrituras()).toHaveLength(0)
  })

  it('4 · preferencia apagada: omitido (las tres bienvenidas comparten interruptor)', async () => {
    m.prefs = [{ bienvenida: false, semanal: true, practico: true, baja_total_el: null }]
    const fetchFn = respuestaOk()
    for (const tipo of ['bienvenida_1', 'bienvenida_2', 'bienvenida_3'] as const) {
      expect(await enviarMailAlDocente(pedido({ tipo }), { env: ENV_BASE, fetchFn })).toEqual({ estado: 'omitido', motivo: 'preferencia_apagada' })
    }
    // Y los otros tipos siguen saliendo.
    const r = await enviarMailAlDocente(pedido({ tipo: 'semanal' }), { env: ENV_BASE, fetchFn })
    expect(r.estado).toBe('enviado')
  })

  it('4 · baja total: omitido para cualquier tipo', async () => {
    m.prefs = [{ bienvenida: true, semanal: true, practico: true, baja_total_el: '2026-11-01T00:00:00Z' }]
    const fetchFn = respuestaOk()
    expect(await enviarMailAlDocente(pedido({ tipo: 'practico' }), { env: ENV_BASE, fetchFn })).toEqual({ estado: 'omitido', motivo: 'baja_total' })
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('4 · sin fila de preferencias: todo activado', async () => {
    m.prefs = []
    expect((await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn: respuestaOk() })).estado).toBe('enviado')
  })

  it('5 · sin docente, sin email, sin verificar o .invalid: omitido', async () => {
    const fetchFn = respuestaOk()
    m.docente = null
    expect(await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn })).toEqual({ estado: 'omitido', motivo: 'sin_docente' })
    m.docente = { email: null, name: 'Ana', verificado: true, google: false, ejemplo: false }
    expect(await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn })).toEqual({ estado: 'omitido', motivo: 'sin_email' })
    m.docente = { email: 'ana@escuela.test', name: 'Ana', verificado: false, google: false, ejemplo: false }
    expect(await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn })).toEqual({ estado: 'omitido', motivo: 'email_sin_verificar' })
    m.docente = { email: 'ana@staging.invalid', name: 'Ana', verificado: true, google: false, ejemplo: false }
    expect(await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn })).toEqual({ estado: 'omitido', motivo: 'email_invalido' })
    expect(fetchFn).not.toHaveBeenCalled()
    expect(escrituras()).toHaveLength(0)
  })

  it('5 · una cuenta de Google cuenta como verificada', async () => {
    m.docente = { email: 'ana@escuela.test', name: 'Ana', verificado: false, google: true, ejemplo: false }
    expect((await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn: respuestaOk() })).estado).toBe('enviado')
  })

  it('6 · en staging sólo delivered@resend.dev o ADMIN_EMAILS', async () => {
    m.entorno = 'staging'
    const fetchFn = respuestaOk()
    expect(await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn })).toEqual({ estado: 'omitido', motivo: 'destinatario_no_permitido' })
    expect(fetchFn).not.toHaveBeenCalled()
    expect((await enviarMailAlDocente(pedido(), { env: { ...ENV_BASE, ADMIN_EMAILS: 'otro@x.test, Ana@Escuela.test' }, fetchFn })).estado).toBe('enviado')
    m.docente = { email: 'delivered@resend.dev', name: 'Ana', verificado: true, google: false, ejemplo: false }
    m.reserva = [{ id: 8 }]
    expect((await enviarMailAlDocente(pedido({ clave: 'otra' }), { env: ENV_BASE, fetchFn })).estado).toBe('enviado')
  })

  it('6 · fuera de producción real (NODE_ENV de prueba) tampoco manda a un docente cualquiera', async () => {
    const fetchFn = respuestaOk()
    expect(await enviarMailAlDocente(pedido(), { env: { ...ENV_BASE, NODE_ENV: 'development' }, fetchFn })).toEqual({ estado: 'omitido', motivo: 'destinatario_no_permitido' })
  })

  it('6 · un docente de prueba con MAESTRIA_MAILS_DESTINO_PRUEBA va a delivered@resend.dev (aunque su email sea .invalid)', async () => {
    m.entorno = 'staging'
    m.docente = { email: 'aa4-docente-1@staging.invalid', name: 'E2E · Docente', verificado: false, google: false, ejemplo: false }
    const fetchFn = respuestaOk()
    const env = { ...ENV_BASE, MAESTRIA_MAILS_DESTINO_PRUEBA: 'delivered@resend.dev' }
    const r = await enviarMailAlDocente(pedido({ userId: 'aa4-docente-1' }), { env, fetchFn })
    expect(r.estado).toBe('enviado')
    const cuerpo = JSON.parse((fetchFn.mock.calls[0] as unknown as [string, { body: string }])[1].body)
    expect(cuerpo.to).toEqual(['delivered@resend.dev'])
  })

  it('6 · la variable de prueba no vale para un docente real ni en producción real', async () => {
    const env = { ...ENV_BASE, MAESTRIA_MAILS_DESTINO_PRUEBA: 'delivered@resend.dev' }
    m.entorno = 'staging'
    expect(await enviarMailAlDocente(pedido(), { env, fetchFn: respuestaOk() })).toEqual({ estado: 'omitido', motivo: 'destinatario_no_permitido' })
    m.entorno = 'production'
    m.docente = { email: 'e2e@escuela.test', name: 'E2E · X', verificado: true, google: false, ejemplo: false }
    const fetchFn = respuestaOk()
    await enviarMailAlDocente(pedido({ userId: 'e2e-1' }), { env, fetchFn })
    const cuerpo = JSON.parse((fetchFn.mock.calls[0] as unknown as [string, { body: string }])[1].body)
    expect(cuerpo.to).toEqual(['e2e@escuela.test'])
  })

  it('7 · idempotencia: si la reserva ya existía, no manda', async () => {
    m.reserva = []
    const fetchFn = respuestaOk()
    expect(await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn })).toEqual({ estado: 'omitido', motivo: 'ya_enviado' })
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('7 · la reserva se hace ANTES de llamar a Resend, con ON CONFLICT', async () => {
    const orden: string[] = []
    const fetchFn = vi.fn(async () => {
      orden.push('resend')
      return new Response(JSON.stringify({ id: 'x' }), { status: 200 })
    })
    const { sql } = await import('@/lib/db')
    const original = vi.mocked(sql).getMockImplementation()!
    vi.mocked(sql).mockImplementation((async (partes: TemplateStringsArray, ...v: unknown[]) => {
      if (partes.join('?').includes('INSERT INTO mails_enviados')) orden.push('reserva')
      return original(partes, ...v)
    }) as unknown as typeof sql)
    await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn })
    vi.mocked(sql).mockImplementation(original)
    expect(orden).toEqual(['reserva', 'resend'])
    expect(m.consultas.find((c) => c.texto.includes('INSERT INTO mails_enviados'))?.texto).toContain('ON CONFLICT (user_id, tipo, clave)')
  })

  it('8 · si Resend responde con error: estado error, anotado, sin lanzar', async () => {
    const fetchFn = vi.fn(async () => new Response('{}', { status: 422 }))
    const r = await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn })
    expect(r).toEqual({ estado: 'error', motivo: 'error_resend' })
    const cierre = escrituras().find((c) => c.texto.startsWith('UPDATE'))
    expect(cierre?.valores).toContain('error')
    expect(cierre?.valores).toContain('resend_422')
  })

  it('8 · si fetch lanza o la plantilla falla: error, anotado, sin lanzar', async () => {
    const fetchFn = vi.fn(async () => {
      throw new Error('red caída')
    })
    expect(await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn })).toEqual({ estado: 'error', motivo: 'error_interno' })
    const cierre = escrituras().find((c) => c.texto.startsWith('UPDATE'))
    expect(cierre?.valores).toContain('error_interno')
    const r = await enviarMailAlDocente(pedido({ clave: 'b', armar: () => { throw new Error('plantilla') } }), { env: ENV_BASE, fetchFn: respuestaOk() })
    expect(r.estado).toBe('error')
  })

  it('nunca loguea el email ni la clave del envío', async () => {
    const errores = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await enviarMailAlDocente(pedido({ clave: 'clave-secreta-123' }), { env: ENV_BASE, fetchFn: vi.fn(async () => new Response('{}', { status: 500 })) })
    const salida = JSON.stringify(errores.mock.calls)
    expect(salida).not.toContain('ana@escuela.test')
    expect(salida).not.toContain('clave-secreta-123')
  })

  it('manda la Idempotency-Key a Resend (userId:tipo:clave)', async () => {
    const fetchFn = respuestaOk()
    await enviarMailAlDocente(pedido({ clave: 'c1' }), { env: ENV_BASE, fetchFn })
    const init = (fetchFn.mock.calls[0] as unknown as [string, { headers: Record<string, string> }])[1]
    expect(init.headers['Idempotency-Key']).toBe('doc-1:bienvenida_1:c1')
  })

  it('un preview de Vercel (VERCEL_ENV=preview) no es producción real aunque la base diga production', async () => {
    const fetchFn = respuestaOk()
    expect(await enviarMailAlDocente(pedido(), { env: { ...ENV_BASE, VERCEL_ENV: 'preview' }, fetchFn })).toEqual({ estado: 'omitido', motivo: 'destinatario_no_permitido' })
    expect((await enviarMailAlDocente(pedido(), { env: { ...ENV_BASE, VERCEL_ENV: 'production' }, fetchFn })).estado).toBe('enviado')
  })

  it('si no se puede saber el entorno de la base NO se asume producción real', async () => {
    m.entorno = null
    const fetchFn = respuestaOk()
    expect(await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn })).toEqual({ estado: 'omitido', motivo: 'destinatario_no_permitido' })
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('sólo le escribe a quien tiene role DOCENTE', async () => {
    await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn: respuestaOk() })
    expect(m.consultas.find((c) => c.texto.includes('FROM users u'))?.texto).toContain("u.role = 'DOCENTE'")
  })

  it('la reserva no reintenta sola un error_interno: sólo los resend_ y los «enviando» colgados', async () => {
    await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn: respuestaOk() })
    const texto = m.consultas.find((c) => c.texto.includes('INSERT INTO mails_enviados'))?.texto ?? ''
    expect(texto).toContain("motivo LIKE 'resend")
    expect(texto).toContain("INTERVAL '10 minutes'")
    expect(texto).not.toContain('IS DISTINCT FROM')
  })
})

describe('LS316b · Resend no responde', () => {
  it('el fetch lleva un AbortSignal.timeout de 20 s', async () => {
    const espiado = vi.spyOn(AbortSignal, 'timeout')
    const fetchFn = respuestaOk()
    await enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn })
    expect(espiado).toHaveBeenCalledWith(20_000)
    const init = fetchFn.mock.calls[0] as unknown as [string, { signal?: AbortSignal }]
    expect(init[1].signal).toBeInstanceOf(AbortSignal)
    espiado.mockRestore()
  })

  it('un fetch que no responde se corta: error_interno, la reserva queda cerrada como error y la Idempotency-Key viaja', async () => {
    const controlador = new AbortController()
    const espiado = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controlador.signal)
    // Un Resend que nunca contesta: sólo termina cuando se corta la señal.
    const fetchFn = vi.fn(
      (_url: string, init: { signal: AbortSignal }) =>
        new Promise<Response>((_ok, rechazar) => {
          init.signal.addEventListener('abort', () => rechazar(new DOMException('The operation timed out.', 'TimeoutError')))
        }),
    )
    const pendiente = enviarMailAlDocente(pedido(), { env: ENV_BASE, fetchFn: fetchFn as unknown as typeof fetch })
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1))
    controlador.abort()
    expect(await pendiente).toEqual({ estado: 'error', motivo: 'error_interno' })
    const cierre = escrituras().find((c) => c.texto.startsWith('UPDATE'))
    expect(cierre?.valores).toContain('error')
    expect(cierre?.valores).toContain('error_interno')
    const init = fetchFn.mock.calls[0][1] as unknown as { headers: Record<string, string> }
    expect(init.headers['Idempotency-Key']).toBe('doc-1:bienvenida_1:unico')
    espiado.mockRestore()
  })
})

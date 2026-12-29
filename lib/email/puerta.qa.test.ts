import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * QA adversarial de la puerta de mails (AI1). Complementa enviar-server.test.ts:
 * acá se intenta que la puerta MANDE lo que no debe. Base y Resend simulados.
 * Docentes y direcciones inventados.
 */
const m = vi.hoisted(() => ({
  consultas: [] as { texto: string; valores: unknown[] }[],
  prefs: [] as Record<string, unknown>[],
  docente: { email: 'docente.prueba@example.com', name: 'Docente Prueba AI', verificado: true, google: false, ejemplo: false } as Record<string, unknown> | null,
  entorno: 'staging' as string | null,
  /** Simula UNIQUE(user_id,tipo,clave): sólo la primera reserva de cada clave devuelve id. */
  reservadas: new Set<string>(),
  siguienteId: 1,
  demoraDeLaBase: 0,
}))

vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?').replace(/\s+/g, ' ').trim()
    m.consultas.push({ texto, valores })
    if (m.demoraDeLaBase) await new Promise((r) => setTimeout(r, m.demoraDeLaBase))
    if (texto.includes('pg_get_constraintdef')) return [{ definicion: "CHECK ((tipo = ANY (ARRAY['resumen_lunes'::text, 'invitado_sin_entrar'::text, 'examen_cerca'::text, 'alerta_gasto'::text])))" }]
    if (texto.includes('to_regclass')) return [{ preferencias: 'mails_preferencias', enviados: 'mails_enviados' }]
    if (texto.includes('FROM mails_preferencias')) return m.prefs
    if (texto.includes('deployment_env')) return m.entorno ? [{ environment: m.entorno }] : []
    if (texto.includes('FROM users u')) return m.docente ? [m.docente] : []
    if (texto.includes('INSERT INTO mails_enviados')) {
      const clave = valores.slice(0, 3).join('|')
      if (m.reservadas.has(clave)) return []
      m.reservadas.add(clave)
      return [{ id: m.siguienteId++ }]
    }
    return []
  }),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { enviarMailAlDocente, produccionRealParaMails, type PedidoDeMail } from '@/lib/email/enviar-server'
import { olvidarLa054 } from '@/lib/email/preferencias-server'
import { armarMail } from '@/lib/email/plantillas'
import { leerBaja } from '@/lib/email/baja'
import { TIPOS_DE_MAIL, preferenciaDe, type TipoDeMail } from '@/lib/email/tipos'

const ENV = {
  MAESTRIA_MAILS_ACTIVOS: '1',
  AUTH_RESEND_KEY: 're_clave_secreta_de_prueba',
  AUTH_EMAIL_FROM: 'MaestrIA <maestria@ingest.test>',
  NODE_ENV: 'production',
  AUTH_SECRET: 'secreto-de-prueba',
}

function plantillaDe(tipo: TipoDeMail, urlDeBaja: string, nombre: string | null) {
  const url = 'https://ejemplo.test/teacher'
  switch (tipo) {
    case 'bienvenida_1':
      return armarMail({ tipo, nombre, urlDelBoton: url }, { urlDeBaja })
    case 'bienvenida_2':
      return armarMail({ tipo, nombre, urlDelBoton: url }, { urlDeBaja })
    case 'bienvenida_3':
      return armarMail({ tipo, nombre, urlDelBoton: url, mensajeParaAlumnos: 'Hola, la tarea.' }, { urlDeBaja })
    case 'practico':
      return armarMail({ tipo, nombre, urlDelBoton: url, alumno: 'Alumno Prueba', tema: 'funciones', aciertos: 7, total: 10 }, { urlDeBaja })
    case 'resumen_lunes':
    case 'semanal':
      return armarMail({ tipo: 'semanal', nombre, urlDelBoton: url, hayActividad: false }, { urlDeBaja })
    case 'invitado_sin_entrar':
      return armarMail({ tipo, nombre, urlDelBoton: url, nombres: ['Lucía (3.º B)'] }, { urlDeBaja })
    case 'examen_cerca':
      return armarMail({ tipo, nombre, urlDelBoton: url, lineas: ['Juan rinde el viernes'] }, { urlDeBaja })
    case 'aviso_plan':
      return armarMail({ tipo: 'instituto_al_plan', nombre, urlDelBoton: url, ultimoDiaGratis: '15 de marzo', primerDiaEnElPlan: '16 de marzo' }, { urlDeBaja })
  }
}

const pedido = (extra: Partial<PedidoDeMail> = {}): PedidoDeMail => ({
  userId: 'docente-qa-1',
  tipo: 'bienvenida_1',
  clave: 'unico',
  armar: ({ nombre, urlDeBaja }) => plantillaDe('bienvenida_1', urlDeBaja, nombre),
  ...extra,
})

const fetchOk = () => vi.fn(async () => new Response(JSON.stringify({ id: 'resend-qa' }), { status: 200 }))
const cuerpoDe = (f: ReturnType<typeof fetchOk>, i = 0) => {
  const [url, init] = f.mock.calls[i] as unknown as [string, { body: string; headers: Record<string, string> }]
  return { url, headers: init.headers, cuerpo: JSON.parse(init.body) as Record<string, unknown> }
}
const insertsDeReserva = () => m.consultas.filter((c) => c.texto.includes('INSERT INTO mails_enviados'))

beforeEach(() => {
  m.consultas.length = 0
  m.prefs = []
  m.docente = { email: 'docente.prueba@example.com', name: 'Docente Prueba AI', verificado: true, google: false, ejemplo: false }
  m.entorno = 'staging'
  m.reservadas = new Set()
  m.siguienteId = 1
  m.demoraDeLaBase = 0
  olvidarLa054()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

describe('QA · staging nunca le escribe a una dirección real', () => {
  it('docente real con email verificado en staging: omitido, sin Resend y sin reservar', async () => {
    const f = fetchOk()
    const r = await enviarMailAlDocente(pedido(), { env: ENV, fetchFn: f })
    expect(r).toEqual({ estado: 'omitido', motivo: 'destinatario_no_permitido' })
    expect(f).not.toHaveBeenCalled()
    expect(insertsDeReserva()).toHaveLength(0)
  })

  it('lo mismo para todos los tipos de mail', async () => {
    for (const tipo of TIPOS_DE_MAIL) {
      const f = fetchOk()
      const r = await enviarMailAlDocente(pedido({ tipo, clave: `k-${tipo}` }), { env: ENV, fetchFn: f })
      expect(r.motivo, tipo).toBe('destinatario_no_permitido')
      expect(f).not.toHaveBeenCalled()
    }
  })

  it('con cuenta de Google verificada tampoco: lo verificado no alcanza, tiene que ser destino permitido', async () => {
    m.docente = { email: 'docente.prueba@example.com', name: 'Docente Prueba AI', verificado: false, google: true, ejemplo: false }
    const f = fetchOk()
    expect((await enviarMailAlDocente(pedido(), { env: ENV, fetchFn: f })).motivo).toBe('destinatario_no_permitido')
    expect(f).not.toHaveBeenCalled()
  })

  it.each([
    'xdelivered@resend.dev',
    'delivered@resend.dev.example.com',
    'delivered@resend.dev, docente.prueba@example.com',
    'delivered@resend.dev\ndocente.prueba@example.com',
    'delivered+etiqueta@resend.dev',
    'delivered@resend.dev@example.com',
  ])('un email parecido a la dirección de prueba (%j) no se confunde con ella', async (email) => {
    m.docente = { email, name: 'Docente Prueba AI', verificado: true, google: false, ejemplo: false }
    const f = fetchOk()
    const r = await enviarMailAlDocente(pedido(), { env: ENV, fetchFn: f })
    expect(r.estado).toBe('omitido')
    expect(f).not.toHaveBeenCalled()
  })

  it('ADMIN_EMAILS se compara por igualdad exacta, no por pedazo', async () => {
    const f = fetchOk()
    const env = { ...ENV, ADMIN_EMAILS: 'prueba@example.com' }
    expect((await enviarMailAlDocente(pedido(), { env, fetchFn: f })).motivo).toBe('destinatario_no_permitido')
    expect(f).not.toHaveBeenCalled()
  })

  it('MAESTRIA_MAILS_DESTINO_PRUEBA con otra dirección no redirige a nadie', async () => {
    m.docente = { email: 'aa4-1@staging.invalid', name: 'E2E · Docente', verificado: false, google: false, ejemplo: false }
    const f = fetchOk()
    const env = { ...ENV, MAESTRIA_MAILS_DESTINO_PRUEBA: 'alguien.real@example.com' }
    const r = await enviarMailAlDocente(pedido({ userId: 'aa4-docente-qa' }), { env, fetchFn: f })
    expect(r.estado).toBe('omitido')
    expect(f).not.toHaveBeenCalled()
  })

  it('docente de prueba redirigido: el único destinatario es delivered@resend.dev (sin cc ni bcc) y su dirección propia no viaja', async () => {
    m.docente = { email: 'docente.real@example.com', name: 'E2E · Docente', verificado: true, google: false, ejemplo: false }
    const f = fetchOk()
    const env = { ...ENV, MAESTRIA_MAILS_DESTINO_PRUEBA: 'delivered@resend.dev' }
    expect((await enviarMailAlDocente(pedido({ userId: 'e2e-qa' }), { env, fetchFn: f })).estado).toBe('enviado')
    const { cuerpo } = cuerpoDe(f)
    expect(cuerpo.to).toEqual(['delivered@resend.dev'])
    expect(cuerpo).not.toHaveProperty('cc')
    expect(cuerpo).not.toHaveProperty('bcc')
    expect(JSON.stringify(cuerpo)).not.toContain('docente.real@example.com')
  })

  it('un docente real (id y nombre comunes) con la variable de prueba puesta NO se redirige', async () => {
    const f = fetchOk()
    const env = { ...ENV, MAESTRIA_MAILS_DESTINO_PRUEBA: 'delivered@resend.dev' }
    const r = await enviarMailAlDocente(pedido({ userId: 'docente-real-9' }), { env, fetchFn: f })
    expect(r.motivo).toBe('destinatario_no_permitido')
    expect(f).not.toHaveBeenCalled()
  })

  it('un nombre que sólo CONTIENE «E2E ·» o un id que contiene «e2e-» a mitad no cuenta como docente de prueba', async () => {
    const env = { ...ENV, MAESTRIA_MAILS_DESTINO_PRUEBA: 'delivered@resend.dev' }
    for (const [id, name] of [['docente-e2e-1', 'Profe E2E · Real'], ['x-aa4-docente-1', 'Docente Prueba AI']] as const) {
      m.docente = { email: 'docente.prueba@example.com', name, verificado: true, google: false, ejemplo: false }
      const f = fetchOk()
      expect((await enviarMailAlDocente(pedido({ userId: id }), { env, fetchFn: f })).estado, id).toBe('omitido')
      expect(f).not.toHaveBeenCalled()
    }
  })

  it('producción real: el docente de prueba NO se redirige (la variable no vale ahí)', async () => {
    m.entorno = 'production'
    m.docente = { email: 'docente.prueba@example.com', name: 'E2E · Docente', verificado: true, google: false, ejemplo: false }
    const f = fetchOk()
    const env = { ...ENV, MAESTRIA_MAILS_DESTINO_PRUEBA: 'delivered@resend.dev' }
    await enviarMailAlDocente(pedido({ userId: 'e2e-qa' }), { env, fetchFn: f })
    expect(cuerpoDe(f).cuerpo.to).toEqual(['docente.prueba@example.com'])
  })

  it('base sin fila deployment_env (o que no contesta): NO se asume producción real, se restringe el destinatario', async () => {
    m.entorno = null
    const f = fetchOk()
    const r = await enviarMailAlDocente(pedido(), { env: ENV, fetchFn: f })
    expect(r).toEqual({ estado: 'omitido', motivo: 'destinatario_no_permitido' })
    expect(f).not.toHaveBeenCalled()
  })

  it('base que lanza al consultar el entorno: tampoco es producción real', async () => {
    const { sql } = await import('@/lib/db')
    const original = vi.mocked(sql).getMockImplementation()!
    vi.mocked(sql).mockImplementation((async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      if (partes.join('?').includes('deployment_env')) throw new Error('sin permisos')
      return original(partes, ...valores)
    }) as never)
    try {
      const f = fetchOk()
      expect((await enviarMailAlDocente(pedido(), { env: ENV, fetchFn: f })).motivo).toBe('destinatario_no_permitido')
      expect(f).not.toHaveBeenCalled()
    } finally {
      vi.mocked(sql).mockImplementation(original)
    }
  })

  it('un preview de Vercel (VERCEL_ENV=preview) con la base de producción NO es producción real', async () => {
    m.entorno = 'production'
    for (const vercel of ['preview', 'development']) {
      const f = fetchOk()
      const r = await enviarMailAlDocente(pedido({ clave: vercel }), { env: { ...ENV, VERCEL_ENV: vercel }, fetchFn: f })
      expect(r.motivo, vercel).toBe('destinatario_no_permitido')
      expect(f).not.toHaveBeenCalled()
    }
  })

  it.each([
    ['production', 'production', undefined, true],
    ['production', 'production', 'production', true],
    ['production', 'production', 'preview', false],
    ['production', 'staging', undefined, false],
    ['production', null, undefined, false],
    ['development', 'production', undefined, false],
    [undefined, 'production', undefined, false],
  ] as const)('produccionRealParaMails(NODE_ENV=%s, base=%s, VERCEL_ENV=%s) → %s', (node, base, vercel, esperado) => {
    expect(produccionRealParaMails({ NODE_ENV: node, VERCEL_ENV: vercel }, base)).toBe(esperado)
  })
})

describe('QA · idempotencia bajo concurrencia', () => {
  it('dos llamadas simultáneas con la misma clave → un solo envío a Resend', async () => {
    m.entorno = 'production'
    m.demoraDeLaBase = 5
    const f = fetchOk()
    const [a, b] = await Promise.all([
      enviarMailAlDocente(pedido(), { env: ENV, fetchFn: f }),
      enviarMailAlDocente(pedido(), { env: ENV, fetchFn: f }),
    ])
    expect(f).toHaveBeenCalledTimes(1)
    expect([a.estado, b.estado].sort()).toEqual(['enviado', 'omitido'])
    const perdedora = a.estado === 'omitido' ? a : b
    expect(perdedora.motivo).toBe('ya_enviado')
  })

  it('veinte llamadas simultáneas → un solo envío', async () => {
    m.entorno = 'production'
    m.demoraDeLaBase = 2
    const f = fetchOk()
    const rs = await Promise.all(Array.from({ length: 20 }, () => enviarMailAlDocente(pedido(), { env: ENV, fetchFn: f })))
    expect(f).toHaveBeenCalledTimes(1)
    expect(rs.filter((r) => r.estado === 'enviado')).toHaveLength(1)
    expect(rs.filter((r) => r.motivo === 'ya_enviado')).toHaveLength(19)
  })

  it('claves distintas o tipos distintos NO se bloquean entre sí', async () => {
    m.entorno = 'production'
    const f = fetchOk()
    await Promise.all([
      enviarMailAlDocente(pedido({ clave: 'a' }), { env: ENV, fetchFn: f }),
      enviarMailAlDocente(pedido({ clave: 'b' }), { env: ENV, fetchFn: f }),
      enviarMailAlDocente(pedido({ tipo: 'practico', clave: 'a' }), { env: ENV, fetchFn: f }),
    ])
    expect(f).toHaveBeenCalledTimes(3)
  })

  it('dos docentes distintos con la misma clave tampoco se pisan', async () => {
    m.entorno = 'production'
    const f = fetchOk()
    await Promise.all([
      enviarMailAlDocente(pedido({ userId: 'doc-a' }), { env: ENV, fetchFn: f }),
      enviarMailAlDocente(pedido({ userId: 'doc-b' }), { env: ENV, fetchFn: f }),
    ])
    expect(f).toHaveBeenCalledTimes(2)
  })

  it('una llamada repetida después de un envío exitoso no vuelve a mandar', async () => {
    m.entorno = 'production'
    const f = fetchOk()
    await enviarMailAlDocente(pedido(), { env: ENV, fetchFn: f })
    const r = await enviarMailAlDocente(pedido(), { env: ENV, fetchFn: f })
    expect(r).toEqual({ estado: 'omitido', motivo: 'ya_enviado' })
    expect(f).toHaveBeenCalledTimes(1)
  })
})

describe('QA · baja total y preferencias valen para TODOS los tipos', () => {
  beforeEach(() => {
    m.entorno = 'production'
  })

  it.each(TIPOS_DE_MAIL.map((t) => [t] as const))('baja total: «%s» no sale ni se reserva', async (tipo) => {
    m.prefs = [{ bienvenida: true, semanal: true, practico: true, baja_total_el: new Date() }]
    const f = fetchOk()
    const r = await enviarMailAlDocente(pedido({ tipo }), { env: ENV, fetchFn: f })
    expect(r).toEqual({ estado: 'omitido', motivo: 'baja_total' })
    expect(f).not.toHaveBeenCalled()
    expect(insertsDeReserva()).toHaveLength(0)
  })

  it('baja total gana aunque cada interruptor esté prendido, y aunque el email sea de producción verificado', async () => {
    m.prefs = [{ bienvenida: true, semanal: true, practico: true, baja_total_el: '2026-11-01T00:00:00Z' }]
    const f = fetchOk()
    for (const tipo of TIPOS_DE_MAIL) await enviarMailAlDocente(pedido({ tipo, clave: tipo }), { env: ENV, fetchFn: f })
    expect(f).not.toHaveBeenCalled()
  })

  it.each([
    ['bienvenida', ['bienvenida_1', 'bienvenida_2', 'bienvenida_3']],
    ['semanal', ['semanal', 'resumen_lunes', 'invitado_sin_entrar', 'examen_cerca']],
    ['practico', ['practico']],
  ] as const)('apagar «%s» corta exactamente sus tipos y deja pasar los otros', async (pref, apagados) => {
    m.prefs = [{ bienvenida: true, semanal: true, practico: true, baja_total_el: null, [pref]: false }]
    for (const tipo of TIPOS_DE_MAIL) {
      const f = fetchOk()
      const r = await enviarMailAlDocente(pedido({ tipo, clave: tipo }), { env: ENV, fetchFn: f })
      if ((apagados as readonly string[]).includes(tipo)) expect(r.motivo, tipo).toBe('preferencia_apagada')
      else expect(r.estado, tipo).toBe('enviado')
    }
  })

  it('una baja total NO se confunde con un baja_total_el vacío o inválido: null → recibe', async () => {
    m.prefs = [{ bienvenida: true, semanal: true, practico: true, baja_total_el: null }]
    expect((await enviarMailAlDocente(pedido(), { env: ENV, fetchFn: fetchOk() })).estado).toBe('enviado')
  })
})

describe('QA · el mail que sale', () => {
  beforeEach(() => {
    m.entorno = 'production'
  })

  it.each(TIPOS_DE_MAIL.map((t) => [t] as const))('«%s» lleva List-Unsubscribe de un clic con un token válido de ESE docente y su preferencia', async (tipo) => {
    const f = fetchOk()
    await enviarMailAlDocente(
      pedido({ tipo, clave: 'k', armar: ({ nombre, urlDeBaja }) => plantillaDe(tipo, urlDeBaja, nombre) }),
      { env: ENV, fetchFn: f },
    )
    const { headers: h, cuerpo, url } = cuerpoDe(f)
    expect(url).toBe('https://api.resend.com/emails')
    expect(h.Authorization).toBe(`Bearer ${ENV.AUTH_RESEND_KEY}`)
    const cab = cuerpo.headers as Record<string, string>
    expect(cab['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    const enlace = cab['List-Unsubscribe'].match(/^<(https:\/\/[^>]+)>$/)
    expect(enlace, 'va entre ángulos y en https').not.toBeNull()
    const token = new URL(enlace![1]).searchParams.get('t')
    expect(new URL(enlace![1]).pathname).toBe('/api/avisos-mail/baja')
    const leido = leerBaja(token)
    expect(leido).toEqual({ ok: true, userId: 'docente-qa-1', tipo: preferenciaDe(tipo) })
    // El link de baja del cuerpo lleva el MISMO token.
    expect(String(cuerpo.text)).toContain(encodeURIComponent(token!))
    expect(String(cuerpo.html)).toContain(encodeURIComponent(token!))
  })

  it('Resend recibe Idempotency-Key = userId:tipo:clave', async () => {
    const f = fetchOk()
    await enviarMailAlDocente(pedido({ tipo: 'practico', clave: 'practico|2026-11-30' }), { env: ENV, fetchFn: f })
    expect(cuerpoDe(f).headers['Idempotency-Key']).toBe('docente-qa-1:practico:practico|2026-11-30')
  })

  it('la clave de Resend y el secreto no aparecen en el cuerpo del mail ni en los logs', async () => {
    const f = fetchOk()
    const espia = vi.spyOn(console, 'error')
    const log = vi.spyOn(console, 'log')
    await enviarMailAlDocente(pedido(), { env: ENV, fetchFn: f })
    const { cuerpo } = cuerpoDe(f)
    for (const secreto of [ENV.AUTH_RESEND_KEY, ENV.AUTH_SECRET]) {
      expect(JSON.stringify(cuerpo)).not.toContain(secreto)
      expect(JSON.stringify([...espia.mock.calls, ...log.mock.calls])).not.toContain(secreto)
    }
  })

  it('Resend caído (500): estado error, anotado, y un reintento posterior puede volver a reservar (no queda «enviado»)', async () => {
    const f = vi.fn(async () => new Response('boom', { status: 500 }))
    const r = await enviarMailAlDocente(pedido(), { env: ENV, fetchFn: f })
    expect(r).toEqual({ estado: 'error', motivo: 'error_resend' })
    const cierre = m.consultas.find((c) => c.texto.startsWith('UPDATE mails_enviados'))
    expect(cierre?.valores).toContain('error')
    expect(cierre?.valores).not.toContain('enviado')
  })

  it('la base caída a mitad de camino no lanza', async () => {
    const { sql } = await import('@/lib/db')
    vi.mocked(sql).mockRejectedValueOnce(new Error('conexión cortada'))
    await expect(enviarMailAlDocente(pedido(), { env: ENV, fetchFn: fetchOk() })).resolves.toMatchObject({ estado: expect.stringMatching(/omitido|error/) })
  })

  it('nombre con HTML o con comas: el primer nombre llega a la plantilla sin romper el mail', async () => {
    m.docente = { email: 'docente.prueba@example.com', name: '<script>alert(1)</script> Pérez', verificado: true, google: false, ejemplo: false }
    const f = fetchOk()
    await enviarMailAlDocente(pedido(), { env: ENV, fetchFn: f })
    const html = String(cuerpoDe(f).cuerpo.html)
    expect(html).not.toContain('<script>')
  })
})

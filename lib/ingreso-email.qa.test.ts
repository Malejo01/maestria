/**
 * QA · AH1: casos borde del ingreso con email y código. Sin red ni base real:
 * `sql` es una tabla `verification_tokens` en memoria y Resend es un fetch simulado.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'

type Fila = { identifier: string; token: string; expires: Date }
let filas: Fila[] = []
let usuarios: { id: string; email: string; created_at: number }[] = []

// Interpreta solo las consultas que hacen pedirCodigo / verificarCodigo / resolverIdDeUsuario.
vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const q = partes.join('?').replace(/\s+/g, ' ').trim()
    if (q.startsWith('SELECT environment')) return [{ environment: 'staging' }]
    if (q.includes("DELETE FROM verification_tokens WHERE expires < NOW()")) {
      // La limpieza real usa NOW() de la base; acá se omite para poder viajar en el tiempo con `ahora`.
      return []
    }
    if (q.startsWith('INSERT INTO verification_tokens')) {
      filas.push({ identifier: String(v[0]), token: String(v[1]), expires: new Date(String(v[2])) })
      return []
    }
    if (q.startsWith('SELECT COUNT(*)')) {
      const ahora = new Date(String(v[1])).getTime()
      return [{ n: filas.filter((f) => f.identifier === v[0] && f.expires.getTime() > ahora).length }]
    }
    if (q.startsWith('SELECT token, expires')) {
      return filas.filter((f) => f.identifier === v[0]).slice(0, 1)
    }
    if (q.startsWith('DELETE FROM verification_tokens WHERE identifier IN')) {
      filas = filas.filter((f) => f.identifier !== v[0] && f.identifier !== v[1])
      return []
    }
    if (q.startsWith('DELETE FROM verification_tokens WHERE identifier = ? AND token = ?') && !q.includes('RETURNING')) {
      filas = filas.filter((f) => !(f.identifier === v[0] && f.token === v[1]))
      return []
    }
    if (q.includes('DELETE FROM verification_tokens WHERE identifier = ? AND token = ? RETURNING')) {
      const antes = filas.length
      const borradas = filas.filter((f) => f.identifier === v[0] && f.token === v[1])
      filas = filas.filter((f) => !(f.identifier === v[0] && f.token === v[1]))
      return antes === filas.length ? [] : borradas.map((b) => ({ token: b.token }))
    }
    if (q.startsWith('DELETE FROM verification_tokens WHERE identifier = ?')) {
      filas = filas.filter((f) => f.identifier !== v[0])
      return []
    }
    if (q.startsWith('SELECT id FROM users')) {
      const [idProv, email] = [String(v[0]), String(v[1])]
      const coin = usuarios.filter((u) => u.id === idProv || u.email.toLowerCase() === email.toLowerCase())
      coin.sort((a, b) => Number(b.id === idProv) - Number(a.id === idProv) || a.created_at - b.created_at)
      return coin.slice(0, 1).map((u) => ({ id: u.id }))
    }
    throw new Error(`consulta no simulada: ${q}`)
  },
}))

import {
  MAX_INTENTOS_POR_CODIGO,
  MAX_PEDIDOS_POR_HORA,
  armarMail,
  destinatarioPermitido,
  emailDisponible,
  esProduccionReal,
  evaluarCodigo,
  generarCodigo,
  hashDelCodigo,
  hashesIguales,
  identificador,
  normalizarCodigo,
  normalizarEmail,
  pedidoPermitido,
  resolverIdDeCuenta,
} from '@/lib/ingreso-email'
import { pedirCodigo, resolverIdDeUsuario, verificarCodigo } from '@/lib/ingreso-email-server'

const EMAIL = 'docente.prueba.ah@example.com'

beforeEach(() => {
  filas = []
  usuarios = []
  vi.stubEnv('AUTH_RESEND_KEY', 're_clave_falsa')
  vi.stubEnv('AUTH_EMAIL_FROM', 'MaestrIA <hola@example.com>')
  vi.stubEnv('AUTH_SECRET', 'secreto-de-prueba')
  vi.stubEnv('ADMIN_EMAILS', 'docente.prueba.ah@example.com')
  vi.stubEnv('NODE_ENV', 'test')
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200 })))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

/** El código que se guardó, recuperado probando los 10^6 posibles no sirve: lo leemos del mail simulado. */
function codigoMandado(): string {
  const llamada = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)!
  const cuerpo = JSON.parse(String((llamada[1] as { body: string }).body)) as { text: string }
  return cuerpo.text.match(/: (\d{6})\./)![1]
}

describe('AH1 · válvula (sin variables no hay email)', () => {
  it('sin AUTH_RESEND_KEY no está disponible', () => {
    expect(emailDisponible({ AUTH_EMAIL_FROM: 'a@b.com' })).toBe(false)
  })
  it('sin AUTH_EMAIL_FROM no está disponible', () => {
    expect(emailDisponible({ AUTH_RESEND_KEY: 're_x' })).toBe(false)
  })
  it('claves en blanco no cuentan', () => {
    expect(emailDisponible({ AUTH_RESEND_KEY: '  ', AUTH_EMAIL_FROM: ' ' })).toBe(false)
  })
  it('con las dos está disponible', () => {
    expect(emailDisponible({ AUTH_RESEND_KEY: 're_x', AUTH_EMAIL_FROM: 'a@b.com' })).toBe(true)
  })
  it('pedirCodigo sin clave devuelve no_disponible y no toca la base ni la red', async () => {
    vi.stubEnv('AUTH_RESEND_KEY', '')
    expect(await pedirCodigo(EMAIL)).toBe('no_disponible')
    expect(filas).toHaveLength(0)
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('AH1 · normalización', () => {
  it('email: recorta, pasa a minúsculas y rechaza basura', () => {
    expect(normalizarEmail('  Docente@Example.COM ')).toBe('docente@example.com')
    for (const malo of ['', 'sin-arroba', 'a@', '@b.com', null, undefined, 42, `${'x'.repeat(300)}@example.com`]) {
      expect(normalizarEmail(malo)).toBeNull()
    }
  })
  it('código: acepta espacios y guiones, rechaza lo que no son 6 dígitos', () => {
    expect(normalizarCodigo('123456')).toBe('123456')
    expect(normalizarCodigo('123 456')).toBe('123456')
    expect(normalizarCodigo('123-456')).toBe('123456')
    for (const malo of ['12345', '1234567', 'abcdef', '', '12 34', null, 123456]) {
      expect(normalizarCodigo(malo)).toBeNull()
    }
  })
  it('generarCodigo siempre da 6 dígitos (con ceros a la izquierda)', () => {
    for (let i = 0; i < 300; i++) expect(generarCodigo()).toMatch(/^\d{6}$/)
  })
})

describe('AH1 · hash del código', () => {
  it('es determinista, depende del email, del código y del secreto', () => {
    const base = hashDelCodigo(EMAIL, '123456', 's')
    expect(hashDelCodigo(EMAIL, '123456', 's')).toBe(base)
    expect(hashDelCodigo('otro@example.com', '123456', 's')).not.toBe(base)
    expect(hashDelCodigo(EMAIL, '123457', 's')).not.toBe(base)
    expect(hashDelCodigo(EMAIL, '123456', 'otro')).not.toBe(base)
    expect(base).toMatch(/^[0-9a-f]{64}$/)
    expect(base).not.toContain('123456')
  })
  it('hashesIguales: longitudes distintas no explotan', () => {
    expect(hashesIguales('ab', 'abc')).toBe(false)
    expect(hashesIguales('', '')).toBe(true)
  })
})

describe('AH1 · límite de 5 pedidos por hora', () => {
  it('pedidoPermitido: 1 a 5 pasan, 6 no', () => {
    expect(MAX_PEDIDOS_POR_HORA).toBe(5)
    for (const n of [1, 2, 5]) expect(pedidoPermitido(n)).toBe(true)
    for (const n of [6, 7, 100]) expect(pedidoPermitido(n)).toBe(false)
  })

  it('los primeros 5 pedidos se mandan; el 6.º da límite y no manda mail', async () => {
    for (let i = 0; i < 5; i++) expect(await pedirCodigo(EMAIL)).toBe('enviado')
    expect(fetch).toHaveBeenCalledTimes(5)
    expect(await pedirCodigo(EMAIL)).toBe('limite')
    expect(fetch).toHaveBeenCalledTimes(5)
  })

  it('el pedido rechazado no suma: no se puede bloquear a otra persona insistiendo', async () => {
    for (let i = 0; i < 5; i++) await pedirCodigo(EMAIL)
    for (let i = 0; i < 10; i++) expect(await pedirCodigo(EMAIL)).toBe('limite')
    expect(filas.filter((f) => f.identifier === identificador('pedido', EMAIL))).toHaveLength(5)
  })

  it('es por email: otro email no se ve afectado', async () => {
    for (let i = 0; i < 6; i++) await pedirCodigo(EMAIL)
    expect(await pedirCodigo('otra.docente@example.com')).toBe('omitido') // no es destinatario de prueba, pero sí se cuenta aparte
  })

  it('pasada la hora vuelve a dejar pedir', async () => {
    const t0 = new Date('2026-11-30T12:00:00Z')
    for (let i = 0; i < 5; i++) await pedirCodigo(EMAIL, t0)
    expect(await pedirCodigo(EMAIL, t0)).toBe('limite')
    expect(await pedirCodigo(EMAIL, new Date(t0.getTime() + 61 * 60_000))).toBe('enviado')
  })

  it('un código nuevo reemplaza al anterior (el viejo deja de servir)', async () => {
    await pedirCodigo(EMAIL)
    const viejo = codigoMandado()
    await pedirCodigo(EMAIL)
    const nuevo = codigoMandado()
    if (viejo !== nuevo) expect(await verificarCodigo(EMAIL, viejo)).toBe('incorrecto')
    expect(await verificarCodigo(EMAIL, nuevo)).toBe('ok')
  })
})

describe('AH1 · vencimiento y verificación', () => {
  const ahora = new Date('2026-11-30T12:00:00Z')
  const hash = hashDelCodigo(EMAIL, '111111', 's')

  it('evaluarCodigo: ok / incorrecto / vencido / sin_codigo / sin_intentos', () => {
    const vigente = { token: hash, expires: new Date(ahora.getTime() + 60_000) }
    expect(evaluarCodigo({ guardado: vigente, hashRecibido: hash, intentosVigentes: 1, ahora })).toBe('ok')
    expect(evaluarCodigo({ guardado: vigente, hashRecibido: hashDelCodigo(EMAIL, '222222', 's'), intentosVigentes: 1, ahora })).toBe('incorrecto')
    expect(evaluarCodigo({ guardado: null, hashRecibido: hash, intentosVigentes: 1, ahora })).toBe('sin_codigo')
    expect(evaluarCodigo({ guardado: vigente, hashRecibido: hash, intentosVigentes: MAX_INTENTOS_POR_CODIGO + 1, ahora })).toBe('sin_intentos')
  })
  it('vence justo a los 10 minutos (el límite exacto ya no sirve)', () => {
    const justo = { token: hash, expires: new Date(ahora.getTime()) }
    expect(evaluarCodigo({ guardado: justo, hashRecibido: hash, intentosVigentes: 1, ahora })).toBe('vencido')
    const casi = { token: hash, expires: new Date(ahora.getTime() + 1) }
    expect(evaluarCodigo({ guardado: casi, hashRecibido: hash, intentosVigentes: 1, ahora })).toBe('ok')
  })
  it('un código ya vencido no entra aunque sea el correcto', async () => {
    const t0 = new Date('2026-11-30T12:00:00Z')
    await pedirCodigo(EMAIL, t0)
    const c = codigoMandado()
    expect(await verificarCodigo(EMAIL, c, new Date(t0.getTime() + 11 * 60_000))).toBe('vencido')
  })
  it('el código sirve una sola vez', async () => {
    await pedirCodigo(EMAIL)
    const c = codigoMandado()
    expect(await verificarCodigo(EMAIL, c)).toBe('ok')
    expect(await verificarCodigo(EMAIL, c)).toBe('sin_codigo')
  })
  it('sin haber pedido nada: sin_codigo', async () => {
    expect(await verificarCodigo(EMAIL, '123456')).toBe('sin_codigo')
  })
  it('después de 5 intentos equivocados, ni el correcto entra', async () => {
    await pedirCodigo(EMAIL)
    const c = codigoMandado()
    const mal = c === '000000' ? '000001' : '000000'
    for (let i = 0; i < MAX_INTENTOS_POR_CODIGO; i++) expect(await verificarCodigo(EMAIL, mal)).toBe('incorrecto')
    expect(await verificarCodigo(EMAIL, c)).toBe('sin_intentos')
  })
  it('el código no se guarda en claro', async () => {
    await pedirCodigo(EMAIL)
    const c = codigoMandado()
    expect(filas.some((f) => f.token.includes(c))).toBe(false)
  })
})

describe('AH1 · cuenta única', () => {
  it('sin usuario existente usa el id del proveedor', () => {
    expect(resolverIdDeCuenta('email-1', null)).toBe('email-1')
  })
  it('con un usuario de Google con ese email usa SU id, no uno nuevo', () => {
    expect(resolverIdDeCuenta('email-1', { id: 'google-123' })).toBe('google-123')
  })
  it('contra la base: mismo email (con otras mayúsculas) → id de Google', async () => {
    usuarios = [{ id: 'google-123', email: 'Docente.Prueba.AH@Example.com', created_at: 1 }]
    expect(await resolverIdDeUsuario(EMAIL, 'email-nuevo')).toBe('google-123')
  })
  it('email desconocido → el id del proveedor', async () => {
    expect(await resolverIdDeUsuario(EMAIL, 'email-nuevo')).toBe('email-nuevo')
  })
  it('si el id del proveedor ya existe, gana ese', async () => {
    usuarios = [
      { id: 'viejo', email: EMAIL, created_at: 1 },
      { id: 'email-nuevo', email: EMAIL, created_at: 2 },
    ]
    expect(await resolverIdDeUsuario(EMAIL, 'email-nuevo')).toBe('email-nuevo')
  })
  it('nunca borra usuarios', async () => {
    usuarios = [{ id: 'google-123', email: EMAIL, created_at: 1 }]
    await resolverIdDeUsuario(EMAIL, 'x')
    expect(usuarios).toHaveLength(1)
  })
})

describe('AH1 · destinatarios y mail', () => {
  it('en producción real, a cualquiera', () => {
    expect(destinatarioPermitido('cualquiera@example.com', { produccionReal: true })).toBe(true)
  })
  it('fuera de producción: solo delivered@resend.dev y ADMIN_EMAILS', () => {
    const o = { produccionReal: false, adminEmails: ' Mauro@Example.com , otra@example.com ' }
    expect(destinatarioPermitido('delivered@resend.dev', o)).toBe(true)
    expect(destinatarioPermitido('DELIVERED@resend.dev', o)).toBe(true)
    expect(destinatarioPermitido('mauro@example.com', o)).toBe(true)
    expect(destinatarioPermitido('docente@example.com', o)).toBe(false)
    expect(destinatarioPermitido('docente@example.com', { produccionReal: false })).toBe(false)
  })
  it('una base marcada staging nunca es producción real, aunque NODE_ENV sea production', () => {
    expect(esProduccionReal('production', 'staging')).toBe(false)
    expect(esProduccionReal('production', 'production')).toBe(true)
    expect(esProduccionReal('production', null)).toBe(true)
    expect(esProduccionReal('development', 'production')).toBe(false)
  })
  it('fuera de producción un destinatario común se omite: no hay llamada a Resend', async () => {
    expect(await pedirCodigo('docente.comun@example.com')).toBe('omitido')
    expect(fetch).not.toHaveBeenCalled()
  })
  it('Resend con error → error (el código ya guardado no se pierde en silencio)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 422 })))
    expect(await pedirCodigo('delivered@resend.dev')).toBe('error')
  })
  it('Resend sin red → error, sin romper', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('fetch failed') }))
    expect(await pedirCodigo('delivered@resend.dev')).toBe('error')
  })
  it('el mail va en voseo, con el código, sin imágenes externas ni la clave', () => {
    const m = armarMail('123456')
    expect(m.texto).toContain('Tu código para entrar a MaestrIA: 123456')
    expect(m.asunto).toContain('MaestrIA')
    expect(m.html).toContain('123456')
    expect(m.html).not.toMatch(/<img|https?:\/\/|url\(/i)
    expect(m.texto).toMatch(/ignorá/)
  })
  it('el pedido manda la clave en el header y nunca en el cuerpo', async () => {
    await pedirCodigo('delivered@resend.dev')
    const [url, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, { headers: Record<string, string>; body: string }]
    expect(url).toBe('https://api.resend.com/emails')
    expect(init.headers.Authorization).toBe('Bearer re_clave_falsa')
    expect(init.body).not.toContain('re_clave_falsa')
  })
})

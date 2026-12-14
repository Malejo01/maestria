import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS334b · El canal de la primera visita: la cookie se lee sin lanzar, se guarda en `users` SOLO si todavía no tenía (nunca pisa), y
 * nunca hace fallar el registro. Las personas con origen no incluyen a los admins.
 */
const m = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  cookiesFalla: false,
  consultas: [] as { texto: string; valores: unknown[] }[],
  filas: [] as Record<string, unknown>[],
  error: null as unknown,
}))
vi.mock('next/headers', () => ({
  cookies: async () => {
    if (m.cookiesFalla) throw new Error('fuera de un pedido')
    return { get: (k: string) => (m.cookies.has(k) ? { value: m.cookies.get(k) } : undefined) }
  },
}))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    m.consultas.push({ texto: partes.join('?').replace(/\s+/g, ' '), valores })
    if (m.error) throw m.error
    return m.filas
  }),
}))

import { leerCookiesDelRegistro, leerOrigenDeLaCookie, personasConOrigen, registrarOrigen } from './origen-server'

beforeEach(() => {
  m.cookies = new Map()
  m.cookiesFalla = false
  m.consultas = []
  m.filas = []
  m.error = null
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.stubEnv('ADMIN_EMAILS', 'jefa@staging.invalid')
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('las cookies del registro', () => {
  it('sin cookies: sin origen y sin consentimiento', async () => {
    expect(await leerCookiesDelRegistro()).toEqual({ origen: null, consintioMeta: false })
    expect(await leerOrigenDeLaCookie()).toBeNull()
  })

  it('con la cookie de origen y el consentimiento «si»', async () => {
    m.cookies.set('maestria_origen', 'ig||2026-12-01')
    m.cookies.set('maestria_cookies', 'si')
    const r = await leerCookiesDelRegistro()
    expect(r.origen).toMatchObject({ origen: 'ig', el: '2026-12-01' })
    expect(r.consintioMeta).toBe(true)
  })

  it('un consentimiento que no es «si» (rechazar, vacío, otra cosa) no es consentimiento', async () => {
    for (const v of ['no', '', 'SI', 'rechazado']) {
      m.cookies.set('maestria_cookies', v)
      expect((await leerCookiesDelRegistro()).consintioMeta, v).toBe(false)
    }
  })

  it('un canal inventado no se acepta como canal', async () => {
    m.cookies.set('maestria_origen', 'hackeo||2026-12-01')
    expect(await leerOrigenDeLaCookie()).toBeNull()
  })

  it('si leer las cookies falla (fuera de un pedido), no lanza: sin datos', async () => {
    m.cookiesFalla = true
    expect(await leerCookiesDelRegistro()).toEqual({ origen: null, consintioMeta: false })
  })
})

describe('registrarOrigen', () => {
  it('sin origen: no escribe nada', async () => {
    await registrarOrigen('al-1')
    expect(m.consultas).toHaveLength(0)
    await registrarOrigen('al-1', null)
    expect(m.consultas).toHaveLength(0)
  })

  it('con solo UTM (sin canal, ref ni anuncio) no hay nada que guardar en users', async () => {
    await registrarOrigen('al-1', { origen: null, ref: null, utmSource: 'newsletter' })
    expect(m.consultas).toHaveLength(0)
  })

  it('guarda el canal solo si todavía no tenía (nunca pisa), para ese usuario', async () => {
    await registrarOrigen('al-1', { origen: 'ig', ref: 'ABC123', el: '2026-12-01' })
    expect(m.consultas).toHaveLength(1)
    expect(m.consultas[0].texto).toMatch(/WHERE id = \? AND origen IS NULL AND origen_ref IS NULL/)
    expect(m.consultas[0].valores).toEqual(['ig', 'ABC123', '2026-12-01', 'al-1'])
  })

  it('la campaña de un anuncio va en origen_ref, antes que el ref', async () => {
    await registrarOrigen('al-1', { origen: 'meta', ref: null, campana: 'AD-NAVIDAD' })
    expect(m.consultas[0].valores).toEqual(['meta', 'AD-NAVIDAD', null, 'al-1'])
  })

  it('si la base falla (¿falta la 044?) no lanza: el registro no puede fallar por esto', async () => {
    m.error = Object.assign(new Error('column does not exist'), { code: '42703' })
    await expect(registrarOrigen('al-1', { origen: 'ig', ref: null })).resolves.toBeUndefined()
    expect(console.warn).toHaveBeenCalled()
  })

  it('sin origenYaLeido lee la cookie por su cuenta', async () => {
    m.cookies.set('maestria_origen', 'wa||2026-12-02')
    await registrarOrigen('al-2')
    expect(m.consultas[0].valores[0]).toBe('wa')
  })
})

describe('personasConOrigen', () => {
  it('rol DOCENTE o ALUMNO (los invitados y sin rol cuentan como alumnos), sin admins', async () => {
    m.filas = [
      { id: 'd1', role: 'DOCENTE', email: 'd1@staging.invalid', origen: 'ig' },
      { id: 'a1', role: 'ALUMNO', email: null, origen: null },
      { id: 'g1', role: null, email: null, origen: 'wa' },
      { id: 'adm', role: 'DOCENTE', email: 'jefa@staging.invalid', origen: 'fb' },
    ]
    const r = await personasConOrigen()
    expect(r.map((p) => [(p as unknown as { id: string }).id, p.rol, p.origen])).toEqual([['d1', 'DOCENTE', 'ig'], ['a1', 'ALUMNO', null], ['g1', 'ALUMNO', 'wa']])
    expect(m.consultas[0].texto).toMatch(/'ejemplo'/)
  })
})

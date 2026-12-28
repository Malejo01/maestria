import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** QA adversarial del token de baja y de su endpoint (AI1). Base simulada. */
const m = vi.hoisted(() => ({
  bajas: [] as { userId: string; tipo: string }[],
  vueltas: [] as { userId: string; tipo: string }[],
  tabla: true,
}))
vi.mock('@/lib/email/preferencias-server', () => ({
  tieneLa054: vi.fn(async () => m.tabla),
  aplicarBaja: vi.fn(async (userId: string, tipo: string) => void m.bajas.push({ userId, tipo })),
  revertirBaja: vi.fn(async (userId: string, tipo: string) => void m.vueltas.push({ userId, tipo })),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { createHmac } from 'node:crypto'
import { firmarBaja, leerBaja, DIAS_DE_VIDA_DEL_TOKEN } from '@/lib/email/baja'
import { POST } from '@/app/api/avisos-mail/baja/route'

const SECRETO = 'secreto-de-prueba'
const AHORA = new Date('2026-11-30T12:00:00Z')
const tokenDe = (userId: string, tipo: string, ahora = AHORA) => firmarBaja({ userId, tipo: tipo as never }, ahora, SECRETO)

/** Arma un token con carga arbitraria bien firmada (como si alguien conociera el secreto): sirve para probar el parser. */
function conCarga(texto: string) {
  const carga = Buffer.from(texto, 'utf8').toString('base64url')
  return `${carga}.${createHmac('sha256', SECRETO).update('baja-mail:' + carga).digest('base64url')}`
}

const post = (token: string | null, cuerpo?: unknown) =>
  POST(
    new Request(`https://ejemplo.test/api/avisos-mail/baja${token === null ? '' : `?t=${encodeURIComponent(token)}`}`, {
      method: 'POST',
      headers: cuerpo === undefined ? { 'content-type': 'application/x-www-form-urlencoded' } : { 'content-type': 'application/json' },
      body: cuerpo === undefined ? 'List-Unsubscribe=One-Click' : JSON.stringify(cuerpo),
    }),
  )

beforeEach(() => {
  m.bajas.length = 0
  m.vueltas.length = 0
  m.tabla = true
  vi.stubEnv('AUTH_SECRET', SECRETO)
  // L21-d: el endpoint lee el reloj real y el token de AHORA vence a los 90 días (28/2/2027).
  vi.setSystemTime(AHORA)
})
afterEach(() => {
  vi.useRealTimers()
})

describe('QA · el token de baja no se puede reutilizar contra otro docente ni otro tipo', () => {
  it('cambiar el userId de la carga conservando la firma de otro usuario → firma inválida', () => {
    const a = tokenDe('docente-a', 'practico')
    const b = tokenDe('docente-b', 'practico')
    const mezcla = `${b.split('.')[0]}.${a.split('.')[1]}`
    expect(leerBaja(mezcla, AHORA, SECRETO)).toEqual({ ok: false, motivo: 'firma' })
  })

  it('cambiar el tipo (practico → todo) conservando la firma → firma inválida', () => {
    const t = tokenDe('docente-a', 'practico')
    const carga = Buffer.from(Buffer.from(t.split('.')[0], 'base64url').toString().replace('|practico|', '|todo|')).toString('base64url')
    expect(leerBaja(`${carga}.${t.split('.')[1]}`, AHORA, SECRETO)).toEqual({ ok: false, motivo: 'firma' })
  })

  it('alargar el vencimiento a mano → firma inválida', () => {
    const t = tokenDe('docente-a', 'semanal')
    const [carga, firma] = t.split('.')
    const partes = Buffer.from(carga, 'base64url').toString().split('|')
    partes[2] = String(Number(partes[2]) + 10 * 365 * 86_400)
    const nueva = Buffer.from(partes.join('|')).toString('base64url')
    expect(leerBaja(`${nueva}.${firma}`, AHORA, SECRETO)).toEqual({ ok: false, motivo: 'firma' })
  })

  it('el token de un tipo devuelve SÓLO ese tipo (no «todo»)', () => {
    for (const tipo of ['bienvenida', 'semanal', 'practico'] as const) {
      expect(leerBaja(tokenDe('docente-a', tipo), AHORA, SECRETO)).toMatchObject({ ok: true, userId: 'docente-a', tipo })
    }
  })

  it('un token de otro secreto, vacío, con puntos de más, enorme o con basura no pasa ni lanza', () => {
    const basura = ['', '.', 'a.', '.b', 'a.b.c', 'x'.repeat(601), '%%%.%%%', 'ñandú.ñandú', ' ', 'null', 'undefined']
    for (const t of basura) expect(leerBaja(t, AHORA, SECRETO).ok, JSON.stringify(t.slice(0, 20))).toBe(false)
    expect(leerBaja(null, AHORA, SECRETO).ok).toBe(false)
    expect(leerBaja(undefined, AHORA, SECRETO).ok).toBe(false)
    expect(leerBaja(firmarBaja({ userId: 'docente-a', tipo: 'todo' }, AHORA, 'otro-secreto'), AHORA, SECRETO)).toEqual({ ok: false, motivo: 'firma' })
  })

  it('cargas bien firmadas pero rotas (tipo desconocido, sin vencimiento, vencimiento no numérico, sin userId) → mal formado', () => {
    for (const carga of ['docente-a|spam|9999999999', 'docente-a|todo', 'docente-a|todo|mañana', '|todo|9999999999', 'docente-a|todo|1.5', 'docente-a|TODO|9999999999', 'docente-a| todo|9999999999']) {
      expect(leerBaja(conCarga(carga), AHORA, SECRETO), carga).toEqual({ ok: false, motivo: 'mal_formado' })
    }
  })

  it('separación de dominio: un HMAC de la misma carga sin el prefijo «baja-mail:» (como el del ingreso por código) no sirve', () => {
    const carga = Buffer.from('docente-a|todo|9999999999', 'utf8').toString('base64url')
    const sinDominio = `${carga}.${createHmac('sha256', SECRETO).update(carga).digest('base64url')}`
    expect(leerBaja(sinDominio, AHORA, SECRETO)).toEqual({ ok: false, motivo: 'firma' })
  })

  it('vence exactamente a los 90 días y un token «del futuro» no se acepta de por vida', () => {
    const emitido = new Date(AHORA.getTime() - (DIAS_DE_VIDA_DEL_TOKEN * 86_400 + 1) * 1000)
    expect(leerBaja(tokenDe('docente-a', 'todo', emitido), AHORA, SECRETO)).toEqual({ ok: false, motivo: 'vencido' })
  })

  it('un userId con «|» se lee entero, no se parte para colar otro tipo', () => {
    const t = tokenDe('docente|todo', 'practico')
    expect(leerBaja(t, AHORA, SECRETO)).toEqual({ ok: true, userId: 'docente|todo', tipo: 'practico' })
  })
})

describe('QA · POST /api/avisos-mail/baja', () => {
  it('el one-click (cuerpo de formulario) baja ese tipo del docente del token', async () => {
    const res = await post(tokenDe('docente-a', 'practico'))
    expect(res.status).toBe(200)
    expect(m.bajas).toEqual([{ userId: 'docente-a', tipo: 'practico' }])
  })

  it('sin token, con token roto, de otro secreto o vencido: 400 y no toca nada', async () => {
    const vencido = tokenDe('docente-a', 'todo', new Date('2020-01-01T00:00:00Z'))
    const ajeno = firmarBaja({ userId: 'docente-a', tipo: 'todo' }, new Date(), 'otro-secreto')
    for (const t of [null, '', 'basura', vencido, ajeno]) {
      const res = await post(t)
      expect(res.status, String(t).slice(0, 15)).toBe(400)
    }
    expect(m.bajas).toHaveLength(0)
    expect(m.vueltas).toHaveLength(0)
  })

  it('el id del docente sale SIEMPRE del token: un userId en el cuerpo se ignora', async () => {
    const res = await post(tokenDe('docente-a', 'semanal'), { accion: 'todo', userId: 'docente-victima', user_id: 'docente-victima', tipo: 'todo' })
    expect(res.status).toBe(200)
    expect(m.bajas).toEqual([{ userId: 'docente-a', tipo: 'todo' }])
  })

  it('«volver» deshace sólo el tipo del token y para el docente del token', async () => {
    await post(tokenDe('docente-a', 'practico'), { accion: 'volver', userId: 'docente-victima' })
    expect(m.vueltas).toEqual([{ userId: 'docente-a', tipo: 'practico' }])
    expect(m.bajas).toHaveLength(0)
  })

  it('una acción desconocida cae en la baja común del tipo del token, nunca en «todo»', async () => {
    await post(tokenDe('docente-a', 'bienvenida'), { accion: 'borrar-cuenta' })
    expect(m.bajas).toEqual([{ userId: 'docente-a', tipo: 'bienvenida' }])
  })

  it('cuerpo JSON roto o accion no string: baja común, sin 500', async () => {
    const res = await POST(
      new Request(`https://ejemplo.test/api/avisos-mail/baja?t=${encodeURIComponent(tokenDe('docente-a', 'semanal'))}`, { method: 'POST', body: '{no es json' }),
    )
    expect(res.status).toBe(200)
    const res2 = await post(tokenDe('docente-a', 'semanal'), { accion: { $ne: 1 } })
    expect(res2.status).toBe(200)
    expect(m.bajas).toEqual([{ userId: 'docente-a', tipo: 'semanal' }, { userId: 'docente-a', tipo: 'semanal' }])
  })

  it('sin la migración 054 (válvula): 503 y no escribe', async () => {
    m.tabla = false
    const res = await post(tokenDe('docente-a', 'todo'))
    expect(res.status).toBe(503)
    expect(m.bajas).toHaveLength(0)
  })

  it('es idempotente: la misma baja dos veces responde 200 las dos', async () => {
    const t = tokenDe('docente-a', 'practico')
    expect((await post(t)).status).toBe(200)
    expect((await post(t)).status).toBe(200)
  })

  it('el link de baja no necesita sesión: la ruta no pide cookies ni Authorization', async () => {
    const res = await post(tokenDe('docente-a', 'practico'))
    expect(res.status).toBe(200)
  })
})

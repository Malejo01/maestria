import { beforeEach, describe, expect, it } from 'vitest'
import { claveDelTope, consumirTope, ipDelPedido, olvidarTopes, reglaDeTope, responderSiSePaso } from './tope-de-escrituras'
import { TOPES } from './textos'

beforeEach(olvidarTopes)

describe('BL3 · qué regla le toca a cada pedido', () => {
  it('las lecturas no llevan tope', () => {
    expect(reglaDeTope('GET', '/api/teacher/quizzes', true)).toBeNull()
    expect(reglaDeTope('HEAD', '/api/student/classrooms', true)).toBeNull()
  })

  it('el webhook de pagos, el cron, auth, el ingreso y los latidos en vivo quedan afuera (tienen lo suyo)', () => {
    for (const ruta of ['/api/pagos/mercadopago', '/api/cron/respaldo', '/api/auth/signin', '/api/ingreso/codigo', '/api/student/en-vivo', '/api/admin/planes']) {
      expect(reglaDeTope('POST', ruta, false), ruta).toBeNull()
    }
  })

  it('unirse por código y bajar de los mails: siempre por IP, aunque haya cuenta', () => {
    expect(reglaDeTope('POST', '/api/classrooms/join', true)).toMatchObject({ grupo: 'unirse', soloPorIp: true, max: 150 })
    expect(reglaDeTope('POST', '/api/avisos-mail/baja', false)).toMatchObject({ grupo: 'baja', soloPorIp: true })
  })

  it('las altas, las materias y los pagos tienen su propio cupo por hora', () => {
    expect(reglaDeTope('POST', '/api/teacher/classrooms', true)?.grupo).toBe('altas-docente')
    expect(reglaDeTope('POST', '/api/teacher/grupos/12/importar', true)?.grupo).toBe('altas-docente')
    expect(reglaDeTope('POST', '/api/autodidacta/materias', true)).toMatchObject({ grupo: 'materias', max: 20 })
    expect(reglaDeTope('POST', '/api/pagos/checkout', true)?.grupo).toBe('pagos')
  })

  it('el resto: 120 por minuto con cuenta, 300 por IP sin cuenta', () => {
    expect(reglaDeTope('PATCH', '/api/user/profile', true)).toMatchObject({ grupo: 'escrituras', max: 120 })
    expect(reglaDeTope('POST', '/api/quiz/save-result', false)).toMatchObject({ grupo: 'escrituras-sin-cuenta', max: 300 })
  })
})

describe('BL3 · la ventana', () => {
  const regla = { max: 3, ventanaMs: 60_000 }

  it('deja pasar hasta el máximo y corta el siguiente, con cuánto esperar', () => {
    expect(consumirTope('k', regla, 0).ok).toBe(true)
    expect(consumirTope('k', regla, 1000).ok).toBe(true)
    expect(consumirTope('k', regla, 2000).ok).toBe(true)
    expect(consumirTope('k', regla, 3000)).toEqual({ ok: false, reintentarEnSegundos: 57 })
  })

  it('vuelve a dejar pasar cuando la ventana se corre; los cortados no cuentan', () => {
    for (const t of [0, 1000, 2000]) consumirTope('k', regla, t)
    consumirTope('k', regla, 3000)
    expect(consumirTope('k', regla, 60_001).ok).toBe(true)
  })

  it('cada clave lleva su cuenta', () => {
    for (const t of [0, 1, 2]) consumirTope('a', regla, t)
    expect(consumirTope('a', regla, 3).ok).toBe(false)
    expect(consumirTope('b', regla, 3).ok).toBe(true)
  })
})

describe('BL3 · la clave', () => {
  const regla = reglaDeTope('POST', '/api/user/profile', true)!
  it('con cuenta, la cuenta; sin cuenta o por IP, la IP', () => {
    expect(claveDelTope(regla, { id: 'u1' }, '1.2.3.4')).toBe('escrituras|u:u1')
    expect(claveDelTope(regla, { email: 'a@x.com' }, '1.2.3.4')).toBe('escrituras|u:a@x.com')
    expect(claveDelTope(regla, {}, '1.2.3.4')).toBe('escrituras|ip:1.2.3.4')
    expect(claveDelTope(reglaDeTope('POST', '/api/classrooms/join', true)!, { id: 'u1' }, '1.2.3.4')).toBe('unirse|ip:1.2.3.4')
  })
  it('la IP es la primera de x-forwarded-for', () => {
    expect(ipDelPedido('9.9.9.9, 10.0.0.1')).toBe('9.9.9.9')
    expect(ipDelPedido(null)).toBe('desconocida')
  })
})

describe('BL3 · la respuesta 429', () => {
  const pedido = { metodo: 'POST', pathname: '/api/classrooms/join', quien: null, forwardedFor: '5.5.5.5' }

  it('la IP 151 de la hora recibe 429 JSON con el texto, un código estable y Retry-After', async () => {
    for (let i = 0; i < 150; i++) expect(responderSiSePaso(pedido, i)).toBeNull()
    const r = responderSiSePaso(pedido, 200)!
    expect(r.status).toBe(429)
    expect(r.headers.get('retry-after')).toBeTruthy()
    const cuerpo = await r.json()
    expect(cuerpo).toMatchObject({ error: TOPES.codigos, codigo: 'tope_de_escrituras' })
  })

  it('otra IP no se ve afectada', () => {
    for (let i = 0; i < 151; i++) responderSiSePaso(pedido, i)
    expect(responderSiSePaso({ ...pedido, forwardedFor: '6.6.6.6' }, 300)).toBeNull()
  })

  it('un docente que escribe 121 veces en un minuto recibe «Vas muy rápido»; otro docente no', async () => {
    const p = { metodo: 'PATCH', pathname: '/api/teacher/quizzes/3', quien: { id: 'doc1' } }
    for (let i = 0; i < 120; i++) expect(responderSiSePaso(p, i)).toBeNull()
    const r = responderSiSePaso(p, 500)!
    expect(r.status).toBe(429)
    expect((await r.json()).error).toBe(TOPES.vasMuyRapido)
    expect(responderSiSePaso({ ...p, quien: { id: 'doc2' } }, 500)).toBeNull()
  })

  it('las lecturas y las rutas exentas nunca se cortan', () => {
    for (let i = 0; i < 1000; i++) {
      expect(responderSiSePaso({ metodo: 'GET', pathname: '/api/teacher/quizzes', quien: { id: 'doc1' } }, i)).toBeNull()
      expect(responderSiSePaso({ metodo: 'POST', pathname: '/api/pagos/mercadopago', quien: null, forwardedFor: '7.7.7.7' }, i)).toBeNull()
    }
  })
})

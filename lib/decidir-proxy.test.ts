import { describe, expect, it } from 'vitest'
import { decidirProxy, type PedidoDelProxy } from './decidir-proxy'
import { RUTAS_PUBLICAS_DE_API } from './rutas-publicas'

const origen = 'https://maestria.test'
function pedido(pathname: string, auth: PedidoDelProxy['auth'] = null): PedidoDelProxy {
  return { nextUrl: { pathname, origin: origen }, auth }
}

describe('BJ5 · decidirProxy sin sesión', () => {
  it('una API privada sin sesión responde 401 sesion_vencida (no un 307)', async () => {
    // BV3: `/api/autodidacta` ya es pública en el proxy (cada ruta decide); ésta sigue privada.
    const r = decidirProxy(pedido('/api/teacher/programs'))
    expect(r.status).toBe(401)
    expect(await r.json()).toEqual({ error: 'sesion_vencida' })
  })

  it('una página privada sigue redirigiendo al ingreso con la ruta de vuelta', () => {
    const r = decidirProxy(pedido('/teacher'))
    expect(r.status).toBe(307)
    expect(r.headers.get('location')).toBe(`${origen}/sign-in?callbackUrl=%2Fteacher`)
  })

  it('las APIs públicas (invitado, auth, webhooks) siguen pasando sin sesión', () => {
    for (const ruta of RUTAS_PUBLICAS_DE_API) {
      const r = decidirProxy(pedido(`${ruta}/algo`))
      expect(r.status, ruta).toBe(200)
      expect(r.headers.get('location'), ruta).toBeNull()
    }
  })

  it('con sesión, nada cambia: pasa, el alumno sigue sin /api/teacher y el admin da 404', () => {
    expect(decidirProxy(pedido('/api/autodidacta/materias', { user: { role: 'ALUMNO' } })).status).toBe(200)
    expect(decidirProxy(pedido('/api/teacher/plan', { user: { role: 'ALUMNO' } })).status).toBe(403)
    expect(decidirProxy(pedido('/api/admin/x', { user: { role: 'DOCENTE', email: 'nadie@x.com' } })).status).toBe(404)
  })
})

describe('BL3 · decidirProxy y el tope de escrituras', () => {
  const escribir = (pathname: string, auth: PedidoDelProxy['auth'], ip = '8.8.8.8'): PedidoDelProxy => ({
    nextUrl: { pathname, origin: origen },
    auth,
    method: 'POST',
    headers: { get: (n: string) => (n === 'x-forwarded-for' ? ip : null) },
  })

  it('la escritura 121 del mismo docente en un minuto responde 429 con el texto; el proxy sigue dejando pasar las anteriores', async () => {
    const quien = { user: { id: 'doc-bl3', role: 'DOCENTE' } }
    for (let i = 0; i < 120; i++) expect(decidirProxy(escribir('/api/user/profile', quien)).status).toBe(200)
    const r = decidirProxy(escribir('/api/user/profile', quien))
    expect(r.status).toBe(429)
    expect((await r.json()).error).toBe('Vas muy rápido: probá de nuevo en un rato.')
  })

  it('un 429 con ?ref= no rompe al proxy: la respuesta admite cookies', async () => {
    const mismo = (): PedidoDelProxy => ({ ...escribir('/api/classrooms/join', null, '5.6.7.8'), nextUrl: { pathname: '/api/classrooms/join', origin: origen, search: '?ref=maria' } as PedidoDelProxy['nextUrl'] })
    for (let i = 0; i < 300; i++) decidirProxy(mismo())
    const r = decidirProxy(mismo())
    expect(r.status).toBe(429)
    expect(r.headers.get('retry-after')).toBeTruthy()
    // Lo que hace proxy.ts (`conOrigen`) con la respuesta: res.cookies.set(...)
    expect(() => r.cookies.set('maestria_origen', 'maria')).not.toThrow()
  })

  it('un pedido que ya se rebotó (401) no gasta cupo ni responde 429', () => {
    for (let i = 0; i < 200; i++) expect(decidirProxy(escribir('/api/teacher/quizzes', null, '4.4.4.4')).status).toBe(401)
  })

  it('el webhook de pagos no se corta por IP', () => {
    for (let i = 0; i < 400; i++) expect(decidirProxy(escribir('/api/pagos/mercadopago', null, '3.3.3.3')).status).toBe(200)
  })

  it('sin método (lo que ya pasaba) no hay tope', () => {
    for (let i = 0; i < 400; i++) expect(decidirProxy(pedido('/api/user/profile', { user: { id: 'sin-metodo' } })).status).toBe(200)
  })
})

describe('LS299 · decidirProxy y la vista previa del grupo', () => {
  const ver = (pathname: string, ip: string): PedidoDelProxy => ({
    nextUrl: { pathname, origin: origen },
    auth: null,
    method: 'GET',
    headers: { get: (n: string) => (n === 'x-forwarded-for' ? ip : null) },
  })

  it('la página /aula/<código> pasa 300 veces por hora desde una IP y la 301 recibe 429', () => {
    for (let i = 0; i < 300; i++) expect(decidirProxy(ver('/aula/ABC234', '2.2.2.2')).status).toBe(200)
    const r = decidirProxy(ver('/aula/ZZZ999', '2.2.2.2'))
    expect(r.status).toBe(429)
    expect(r.headers.get('retry-after')).toBeTruthy()
  })

  it('las demás páginas no cuentan', () => {
    for (let i = 0; i < 400; i++) expect(decidirProxy(ver('/aulas', '3.3.3.3')).status).toBe(200)
  })

  it('LS349 · la página /informe/<token> pasa 300 veces por hora desde una IP y la 301 recibe 429', () => {
    for (let i = 0; i < 300; i++) expect(decidirProxy(ver('/informe/tokenDeLaFamilia', '4.4.4.4')).status).toBe(200)
    const r = decidirProxy(ver('/informe/tokenDeLaFamilia', '4.4.4.4'))
    expect(r.status).toBe(429)
    expect(r.headers.get('retry-after')).toBeTruthy()
  })
})

describe('CX2 · una cuenta de alumno solo ve (GET) la invitación de instituto', () => {
  const alumno = { user: { role: 'ALUMNO', email: 'a@x.com' } }
  const conMetodo = (ruta: string, method: string) => ({ ...pedido(ruta, alumno), method })
  it('GET /teacher/institucion/unirse/<token>: sigue de largo', () => {
    const r = decidirProxy(conMetodo('/teacher/institucion/unirse/tok', 'GET'))
    expect(r.status).toBe(200)
    expect(r.headers.get('location')).toBeNull()
  })
  it.each([
    ['POST', '/teacher/institucion/unirse/tok'],
    ['GET', '/teacher/institucion/unirse/a/b'],
    ['GET', '/teacher/institucion'],
    ['GET', '/teacher'],
  ])('%s %s: redirige a / como hoy', (metodo, ruta) => {
    const r = decidirProxy(conMetodo(ruta, metodo))
    expect(r.status).toBe(307)
    expect(r.headers.get('location')).toBe(`${origen}/`)
  })
  it('POST /api/teacher/institucion/unirse: 403 como hoy', () => {
    expect(decidirProxy(conMetodo('/api/teacher/institucion/unirse', 'POST')).status).toBe(403)
  })
  it('con dobles barras se decide sobre la ruta normalizada', () => {
    expect(decidirProxy(conMetodo('//teacher//institucion/unirse/x', 'GET')).status).toBe(200)
    expect(decidirProxy(conMetodo('//teacher//institucion/unirse/x', 'POST')).status).toBe(307)
  })
})

describe('LS285 · el alumno no entra a /teacher ni a /api/teacher por una variante de la ruta', () => {
  const alumno = { user: { role: 'ALUMNO', email: 'a@x.com' } }
  it.each([
    '//api/teacher/quizzes',
    '/api//teacher/quizzes',
    '/API/teacher/quizzes',
    '/api/%74eacher/quizzes',
    '/api/teacher%2Fquizzes',
    '/api/teacher/',
    '/api/./teacher/quizzes',
  ])('API %s: 403', (ruta) => {
    expect(decidirProxy(pedido(ruta, alumno)).status).toBe(403)
  })
  it.each(['//teacher', '/Teacher/', '/%74eacher/materias', '/teacher/', '/./teacher'])('página %s: redirige a la portada', (ruta) => {
    const r = decidirProxy(pedido(ruta, alumno))
    expect(r.status).toBe(307)
    expect(r.headers.get('location')).toBe(`${origen}/`)
  })
  it.each(['//admin', '/ADMIN/x', '/%61dmin', '/api//admin/x', '/api/%61dmin/x'])('admin %s con un no admin: no pasa', (ruta) => {
    const r = decidirProxy(pedido(ruta, { user: { role: 'DOCENTE', email: 'nadie@x.com' } }))
    const bloqueada = r.status === 404 || Boolean(r.headers.get('x-middleware-rewrite')?.endsWith('/_no-existe'))
    expect(bloqueada).toBe(true)
  })
  it('una ruta común no se confunde', () => {
    expect(decidirProxy(pedido('/api/teachers-guide', alumno)).status).toBe(200)
    expect(decidirProxy(pedido('/teachershop', alumno)).status).toBe(200)
  })
})

describe('LS285b · el tope de escrituras clasifica la ruta normalizada', () => {
  it('«/api//classrooms/join» cuenta como «unirse» (300 por hora por IP) y no se escapa del tope', () => {
    const ip = '9.9.9.9'
    const intento = (): PedidoDelProxy => ({
      nextUrl: { pathname: '/api//classrooms/join', origin: origen },
      auth: null,
      method: 'POST',
      headers: { get: (n: string) => (n === 'x-forwarded-for' ? ip : null) },
    })
    // Sin sesión y fuera de las rutas públicas la ruta cruda se rebota (401); con sesión pasa al tope.
    const conSesion = (): PedidoDelProxy => ({ ...intento(), auth: { user: { id: 'u-ls285b', role: 'ALUMNO' } } })
    // Con la ruta cruda cae en «escrituras» (120 por minuto) y corta antes; con la normalizada es «unirse» (300 por hora).
    for (let i = 0; i < 150; i++) expect(decidirProxy(conSesion()).status).toBe(200)
    for (let i = 150; i < 300; i++) decidirProxy(conSesion())
    expect(decidirProxy(conSesion()).status).toBe(429)
  })
})

describe('BU2 · decidirProxy reescribe /profes por ángulo', () => {
  const profes = (query: string, auth: PedidoDelProxy['auth'] = null): PedidoDelProxy => ({
    nextUrl: { pathname: '/profes', origin: origen, search: query ? `?${query}` : '', searchParams: new URLSearchParams(query) },
    auth,
  })
  const destino = (r: ReturnType<typeof decidirProxy>) => r.headers.get('x-middleware-rewrite')

  it('utm_content a1/a2/a3 → la variante, con la query entera (las UTM no se pierden)', () => {
    const q = 'utm_source=instagram&utm_medium=paid&utm_campaign=profes-2026-12&utm_content=a2-revisas-feed45'
    const r = decidirProxy(profes(q))
    expect(r.status).toBe(200)
    expect(destino(r)).toBe(`${origen}/profes/a2?${q}`)
    expect(destino(decidirProxy(profes('a=3&origen=meta&ref=AD-x')))).toBe(`${origen}/profes/a3?a=3&origen=meta&ref=AD-x`)
    expect(destino(decidirProxy(profes('utm_content=a1-falta-story916')))).toContain('/profes/a1?')
  })

  it('sin ángulo, o con uno desconocido, la página de siempre (sin reescritura)', () => {
    expect(destino(decidirProxy(profes('')))).toBeNull()
    expect(destino(decidirProxy(profes('origen=meta&ref=AD-x')))).toBeNull()
    expect(destino(decidirProxy(profes('utm_content=a9-x')))).toBeNull()
  })

  it('también con sesión (docente o alumno): es una página pública, la sesión no cambia el ángulo', () => {
    expect(destino(decidirProxy(profes('a=1', { user: { role: 'DOCENTE' } })))).toBe(`${origen}/profes/a1?a=1`)
    expect(destino(decidirProxy(profes('a=1', { user: { role: 'ALUMNO' } })))).toBe(`${origen}/profes/a1?a=1`)
  })

  it('otras rutas con utm_content no se reescriben', () => {
    const r = decidirProxy({ nextUrl: { pathname: '/precios', origin: origen, search: '?utm_content=a1-x', searchParams: new URLSearchParams('utm_content=a1-x') }, auth: null })
    expect(destino(r)).toBeNull()
  })

  it('un pedido sin searchParams (los de antes) sigue pasando', () => {
    expect(decidirProxy(pedido('/profes')).status).toBe(200)
    expect(destino(decidirProxy(pedido('/profes')))).toBeNull()
  })
})

describe('CW2 · el proxy y la docente nueva (cuenta sin rol)', () => {
  const sinRol: PedidoDelProxy['auth'] = { user: { id: 'u1', role: null } }
  it('deja pasar la página y la ruta de la invitación a una cuenta sin rol', () => {
    for (const ruta of ['/teacher/institucion/unirse/abc', '/api/teacher/institucion/unirse']) {
      const r = decidirProxy(pedido(ruta, sinRol))
      expect(r.status, ruta).toBe(200)
      expect(r.headers.get('location'), ruta).toBeNull()
    }
  })
  it('el alumno sigue sin /teacher ni /api/teacher, también en la invitación', async () => {
    const alumno: PedidoDelProxy['auth'] = { user: { id: 'u2', role: 'ALUMNO' } }
    expect(decidirProxy(pedido('/teacher/institucion/unirse/abc', alumno)).headers.get('location')).toBe(`${origen}/`)
    expect(decidirProxy(pedido('/api/teacher/institucion/unirse', alumno)).status).toBe(403)
  })
  it('sin sesión, la invitación manda al ingreso', () => {
    expect(decidirProxy(pedido('/teacher/institucion/unirse/abc')).status).toBe(307)
  })
})

describe('L62-7 · sin sesión, lo que no existe es 404 y no el ingreso', () => {
  const es404 = (ruta: string) => {
    const r = decidirProxy(pedido(ruta))
    expect(r.headers.get('x-middleware-rewrite'), ruta).toBe(`${origen}/_no-existe`)
    expect(r.headers.get('location'), ruta).toBeNull()
    // Nunca `next()`: no se sirve la ruta pedida.
    expect(r.headers.get('x-middleware-next'), ruta).toBeNull()
  }

  it.each(['/profe', '/alumno', '/instituto', '/teachershop', '/cuentas', '/practicar-ya', '/_no-existe', '/Profe', '//profe'])('%s: 404', es404)

  const PROTEGIDAS = ['/teacher', '/cuenta', '/admin', '/practicar', '/tips']
  const variantes = PROTEGIDAS.flatMap((p) => [p, `${p}/algo`, `/${p}`, p.toUpperCase()])
  it.each(variantes)('%s: al ingreso, con la ruta de vuelta', (ruta) => {
    const r = decidirProxy(pedido(ruta))
    expect(r.status).toBe(307)
    const destino = new URL(r.headers.get('location')!)
    expect(destino.pathname).toBe('/sign-in')
    expect(destino.searchParams.get('callbackUrl')).toBe(ruta)
  })

  it('una API que no existe sigue dando 401, no 404', () => {
    expect(decidirProxy(pedido('/api/no-existe')).status).toBe(401)
  })

  it('con sesión, una ruta que no existe sigue de largo (Next da su 404)', () => {
    expect(decidirProxy(pedido('/profe', { user: { role: 'DOCENTE' } })).headers.get('x-middleware-rewrite')).toBeNull()
  })
})

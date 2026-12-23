import { beforeEach, describe, expect, it } from 'vitest'
import { claveDelTope, consumirTope, esLinkDeCurso, olvidarTopes, reglaDeTope, responderSiSePaso } from './tope-de-escrituras'
import { PORTAL, TOPES } from './textos'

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
    expect(reglaDeTope('POST', '/api/classrooms/join', true)).toMatchObject({ grupo: 'unirse', soloPorIp: true, max: 300 })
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
  it('sin ninguna IP no hay clave por IP (null), pero la de cuenta sí', () => {
    expect(claveDelTope(regla, {}, null)).toBeNull()
    expect(claveDelTope(reglaDeTope('POST', '/api/classrooms/join', true)!, { id: 'u1' }, null)).toBeNull()
    expect(claveDelTope(regla, { id: 'u1' }, null)).toBe('escrituras|u:u1')
  })
})

describe('BL3 · la respuesta 429', () => {
  const pedido = { metodo: 'POST', pathname: '/api/classrooms/join', quien: null, forwardedFor: '5.5.5.5' }

  it('la IP 301 de la hora recibe 429 JSON con el texto, un código estable y Retry-After', async () => {
    for (let i = 0; i < 300; i++) expect(responderSiSePaso(pedido, i)).toBeNull()
    const r = responderSiSePaso(pedido, 200)!
    expect(r.status).toBe(429)
    expect(r.headers.get('retry-after')).toBeTruthy()
    const cuerpo = await r.json()
    expect(cuerpo).toMatchObject({ error: TOPES.codigos, codigo: 'tope_de_escrituras' })
  })

  it('otra IP no se ve afectada', () => {
    for (let i = 0; i < 301; i++) responderSiSePaso(pedido, i)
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

describe('BL3 · ajustes del revisor', () => {
  it('sin ninguna IP, un pedido sin cuenta no lleva tope; con cuenta sí', () => {
    const sinCuenta = { metodo: 'POST', pathname: '/api/quiz/save-result', quien: null }
    for (let i = 0; i < 1000; i++) expect(responderSiSePaso(sinCuenta, i)).toBeNull()
    const unirse = { metodo: 'POST', pathname: '/api/classrooms/join', quien: { id: 'u1' } }
    for (let i = 0; i < 1000; i++) expect(responderSiSePaso(unirse, i)).toBeNull()
    const conCuenta = { metodo: 'PATCH', pathname: '/api/user/profile', quien: { id: 'u9' } }
    for (let i = 0; i < 120; i++) responderSiSePaso(conCuenta, i)
    expect(responderSiSePaso(conCuenta, 500)!.status).toBe(429)
  })

  it('x-real-ip cuenta cuando no hay x-forwarded-for', () => {
    const p = { metodo: 'POST', pathname: '/api/classrooms/join', quien: null, realIp: '2.2.2.2' }
    for (let i = 0; i < 300; i++) responderSiSePaso(p, i)
    expect(responderSiSePaso(p, 400)!.status).toBe(429)
    expect(responderSiSePaso({ ...p, realIp: '3.3.3.3' }, 400)).toBeNull()
  })

  it('la respuesta 429 es un NextResponse: tiene .cookies', () => {
    const p = { metodo: 'POST', pathname: '/api/classrooms/join', quien: null, forwardedFor: '1.1.1.1' }
    for (let i = 0; i < 300; i++) responderSiSePaso(p, i)
    const r = responderSiSePaso(p, 400)!
    r.cookies.set('x', '1')
    expect(r.cookies.get('x')?.value).toBe('1')
  })

  it('altas del docente: 600 por hora', () => {
    expect(reglaDeTope('POST', '/api/teacher/alumnos', true)).toMatchObject({ grupo: 'altas-docente', max: 600 })
  })

  it('el barrido corre como mucho una vez por minuto y borra las claves vencidas', () => {
    const regla = { max: 5, ventanaMs: 60_000 }
    consumirTope('vieja', regla, 0)
    // Dentro del primer minuto del barrido anterior no se barre: la vieja sigue en el mapa (se nota porque cuenta).
    for (let i = 0; i < 5; i++) consumirTope('otra', regla, 30_000 + i)
    expect(consumirTope('vieja', regla, 30_100).ok).toBe(true)
    // Pasada la hora, el siguiente pedido barre y la vencida desaparece (vuelve a empezar de cero).
    consumirTope('nueva', regla, 4 * 3_600_000)
    expect(consumirTope('vieja', regla, 4 * 3_600_000 + 1).ok).toBe(true)
  })
})

describe('LS299 · la vista previa del código de grupo: mismo número que «unirse», contador propio', () => {
  it('el GET de la API y la página /aula/<código> llevan 300 por hora por IP, igual que unirse pero en otro contador', () => {
    const unirse = reglaDeTope('POST', '/api/classrooms/join', false)!
    for (const [ruta, cuenta] of [['/api/classrooms/join', false], ['/aula/ABC234', false], ['/aula/ABC234', true]] as const) {
      const r = reglaDeTope('GET', ruta, cuenta)!
      expect(r, ruta).toMatchObject({ soloPorIp: true, max: unirse.max, ventanaMs: unirse.ventanaMs, mensaje: unirse.mensaje })
      expect(r.grupo, ruta).not.toBe(unirse.grupo)
    }
  })

  it('lo que no es la vista previa sigue sin tope: /aula sola, /aulas, otras lecturas, otros métodos de la página', () => {
    expect(reglaDeTope('GET', '/aula', false)).toBeNull()
    expect(reglaDeTope('GET', '/aulas', false)).toBeNull()
    expect(reglaDeTope('GET', '/aulas/3', false)).toBeNull()
    expect(reglaDeTope('GET', '/api/student/classrooms', true)).toBeNull()
    expect(reglaDeTope('GET', '/teacher/grupos/3', true)).toBeNull()
    expect(reglaDeTope('POST', '/aula/ABC234', false)).toBeNull()
  })

  it('no comparten la cuenta: 300 vistas no le restan nada a unirse; la vista 301 recibe 429; otra IP no', async () => {
    const ver = { metodo: 'GET', pathname: '/aula/ABC234', quien: null, forwardedFor: '7.7.7.7' }
    const unir = { metodo: 'POST', pathname: '/api/classrooms/join', quien: null, forwardedFor: '7.7.7.7' }
    for (let i = 0; i < 300; i++) expect(responderSiSePaso(ver, i)).toBeNull()
    // Con las 300 vistas gastadas, unirse sigue entero: los 300 de la misma IP pasan.
    for (let i = 0; i < 300; i++) expect(responderSiSePaso(unir, 400 + i)).toBeNull()
    expect(responderSiSePaso(unir, 800)!.status).toBe(429)
    const r = responderSiSePaso(ver, 400)!
    expect(r.status).toBe(429)
    expect(r.headers.get('retry-after')).toBeTruthy()
    // La página no es una API: responde un texto, no un JSON que se vería crudo.
    expect(r.headers.get('content-type')).toContain('text/plain')
    expect(await r.text()).toBe(TOPES.codigos)
    expect(responderSiSePaso({ ...ver, forwardedFor: '8.8.8.8' }, 400)).toBeNull()
  })

  it('el GET de la API, que lo lee el cliente, sigue respondiendo JSON', async () => {
    const api = { metodo: 'GET', pathname: '/api/classrooms/join', quien: null, forwardedFor: '9.9.9.9' }
    for (let i = 0; i < 300; i++) responderSiSePaso(api, i)
    const r = responderSiSePaso(api, 400)!
    expect(r.status).toBe(429)
    expect(await r.json()).toMatchObject({ error: TOPES.codigos, codigo: 'tope_de_escrituras' })
  })
})

describe('LS349 · el informe para la familia lleva el mismo tope por IP que la vista previa, con su contador y su texto', () => {
  it('GET /informe/<token> lleva 300 por hora por IP, en otro contador que unirse y la vista previa', () => {
    const r = reglaDeTope('GET', '/informe/abc_DEF-123', false)!
    expect(r).toMatchObject({ soloPorIp: true, max: 300, ventanaMs: 3_600_000, mensaje: TOPES.vasMuyRapido })
    expect(r.grupo).not.toBe(reglaDeTope('POST', '/api/classrooms/join', false)!.grupo)
    expect(r.grupo).not.toBe(reglaDeTope('GET', '/aula/ABC234', false)!.grupo)
    expect(reglaDeTope('GET', '/informe/abc', true)!.grupo).toBe(r.grupo)
  })

  it('lo demás de /informe sigue sin tope: la raíz, otros métodos', () => {
    expect(reglaDeTope('GET', '/informe', false)).toBeNull()
    expect(reglaDeTope('GET', '/informes/abc', false)).toBeNull()
    expect(reglaDeTope('POST', '/informe/abc', false)).toBeNull()
  })

  it('el pedido 301 desde una misma IP recibe 429 con texto (es una página) y otra IP no', async () => {
    const ver = { metodo: 'GET', pathname: '/informe/tok123', quien: null, forwardedFor: '5.5.5.5' }
    for (let i = 0; i < 300; i++) expect(responderSiSePaso(ver, i)).toBeNull()
    const r = responderSiSePaso(ver, 400)!
    expect(r.status).toBe(429)
    expect(r.headers.get('content-type')).toContain('text/plain')
    expect(await r.text()).toBe(TOPES.vasMuyRapido)
    expect(responderSiSePaso({ ...ver, forwardedFor: '6.6.6.6' }, 400)).toBeNull()
  })
})

describe('BV4 · entrar al portal de un instituto: 150 por hora por IP (COM1a)', () => {
  it('la regla propia solo cubre «entrar», por IP aunque haya cuenta', () => {
    const regla = reglaDeTope('POST', '/api/i/instituto-demo/entrar', false)
    expect(regla).toMatchObject({ grupo: 'portal-entrar', max: 150, ventanaMs: 60 * 60_000, soloPorIp: true })
    expect(reglaDeTope('POST', '/api/i/instituto-demo/entrar', true)?.grupo).toBe('portal-entrar')
    expect(reglaDeTope('POST', '/api/i/instituto-demo/materias', false)?.grupo).toBe('escrituras-sin-cuenta')
    expect(reglaDeTope('POST', '/api/i/instituto-demo/salir', false)?.grupo).toBe('escrituras-sin-cuenta')
  })

  it('el pedido 151 de la misma IP en la hora recibe 429 con el texto del portal', async () => {
    olvidarTopes()
    const pedido = { metodo: 'POST', pathname: '/api/i/instituto-demo/entrar', quien: null, forwardedFor: '203.0.113.9' }
    for (let i = 0; i < 150; i++) expect(responderSiSePaso(pedido, 1000 + i)).toBeNull()
    const r = responderSiSePaso(pedido, 2000)
    expect(r?.status).toBe(429)
    expect((await r!.json()).error).toBe(PORTAL.errores.tope)
    expect(responderSiSePaso({ ...pedido, forwardedFor: '203.0.113.10' }, 2000)).toBeNull()
  })
})

describe('BY6 · los resultados de «Me preparo solo»: 30 por hora por cuenta', () => {
  it('un invitado del portal (sin sesión de cuenta) no cuenta por IP con 30 por hora: cae en las escrituras sin cuenta', () => {
    const regla = reglaDeTope('POST', '/api/autodidacta/12/resultados', false)
    expect(regla?.grupo).toBe('escrituras-sin-cuenta')
    expect(regla?.max).toBe(300)
  })
  const ruta = '/api/autodidacta/12/resultados'

  it('la regla propia solo cubre POST .../resultados; las demás escrituras no cambian', () => {
    expect(reglaDeTope('POST', ruta, true)).toMatchObject({ grupo: 'autodidacta-resultados', max: 30, ventanaMs: 60 * 60_000 })
    expect(reglaDeTope('POST', ruta, true)?.soloPorIp).toBeUndefined()
    expect(reglaDeTope('PATCH', '/api/autodidacta/12', true)?.grupo).toBe('escrituras')
    expect(reglaDeTope('POST', '/api/autodidacta/12/trabajo-practico', true)?.grupo).toBe('escrituras')
    expect(reglaDeTope('POST', '/api/autodidacta/materias', true)?.grupo).toBe('materias')
    expect(reglaDeTope('POST', '/api/autodidacta/12/resultados/otra', true)?.grupo).toBe('escrituras')
  })

  it('el pedido 31 de la misma cuenta recibe 429 con el texto de siempre; otra cuenta no', () => {
    const pedido = { metodo: 'POST', pathname: ruta, quien: { id: 'u1' } }
    for (let i = 0; i < 30; i++) expect(responderSiSePaso(pedido, 1000 + i)).toBeNull()
    const r = responderSiSePaso(pedido, 2000)
    expect(r?.status).toBe(429)
    expect(responderSiSePaso({ ...pedido, quien: { id: 'u2' } }, 2000)).toBeNull()
  })

  it('el texto es el de siempre', async () => {
    const pedido = { metodo: 'POST', pathname: ruta, quien: { id: 'u1' } }
    for (let i = 0; i < 30; i++) responderSiSePaso(pedido, 1000 + i)
    const cuerpo = await responderSiSePaso(pedido, 2000)!.json()
    expect(cuerpo.error).toBe(TOPES.vasMuyRapido)
  })
})

describe('BZ2 · los cursos del instituto', () => {
  it('el link de un curso (GET) tiene su propio contador por IP, 200 por hora (COM1b)', () => {
    expect(esLinkDeCurso('GET', '/i/instituto-demo/c/abc')).toBe(true)
    expect(esLinkDeCurso('GET', '/i/instituto-demo')).toBe(false)
    expect(esLinkDeCurso('POST', '/i/instituto-demo/c/abc')).toBe(false)
    expect(reglaDeTope('GET', '/i/instituto-demo/c/abc', false)).toMatchObject({ grupo: 'link-de-curso', max: 200, soloPorIp: true })
  })
  it('sumarse: 30 por hora por cuenta; crear y renovar cursos: 60 por hora por docente', () => {
    expect(reglaDeTope('POST', '/api/i/instituto-demo/cursos', true)).toMatchObject({ grupo: 'curso-sumarse', max: 30 })
    expect(reglaDeTope('POST', '/api/teacher/institucion/cursos', true)).toMatchObject({ grupo: 'cursos-docente', max: 60 })
    expect(reglaDeTope('PATCH', '/api/teacher/institucion/cursos/4', true)).toMatchObject({ grupo: 'cursos-docente' })
    expect(reglaDeTope('DELETE', '/api/teacher/institucion/cursos/4/alumnos/7', true)).toMatchObject({ grupo: 'cursos-docente' })
  })
  it('salir y cambiar el consentimiento del curso quedan bajo el tope general de escrituras', () => {
    expect(reglaDeTope('PUT', '/api/autodidacta/70/curso', true)).toMatchObject({ grupo: 'escrituras' })
    expect(reglaDeTope('DELETE', '/api/autodidacta/70/curso', true)).toMatchObject({ grupo: 'escrituras' })
  })
})

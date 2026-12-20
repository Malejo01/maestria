import { describe, expect, it } from 'vitest'
import {
  accionDeLaMarca,
  aplicarMarcaSinPixel,
  COOKIE_SIN_PIXEL,
  esOrigenDeAnuncio,
  hayMarcaSinPixel,
  pixelPermitido,
  sesionParaPixel,
  type PaginaConPixel,
  type SesionParaPixel,
} from './pixel-guardia'

const SESIONES: SesionParaPixel[] = ['ninguna', 'alumno', 'invitado', 'docente']

describe('sesionParaPixel (BU1)', () => {
  it('distingue las cuatro y ante la duda es alumno', () => {
    expect(sesionParaPixel(null)).toBe('ninguna')
    expect(sesionParaPixel({ role: 'DOCENTE' })).toBe('docente')
    expect(sesionParaPixel({ role: 'ALUMNO' })).toBe('alumno')
    expect(sesionParaPixel({ role: null })).toBe('alumno')
    expect(sesionParaPixel({ role: 'DOCENTE', isGuest: true })).toBe('invitado')
    expect(sesionParaPixel({ isGuest: true, role: 'ALUMNO' })).toBe('invitado')
  })
})

describe('esOrigenDeAnuncio (BU1)', () => {
  it('reconoce origen=meta, una campaña AD- y un utm_source de Meta, solo en la URL', () => {
    expect(esOrigenDeAnuncio(new URLSearchParams('origen=meta'))).toBe(true)
    expect(esOrigenDeAnuncio({ ref: 'AD-X1' })).toBe(true)
    expect(esOrigenDeAnuncio({ utm_source: 'facebook' })).toBe(true)
  })
  it('un canal orgánico, un código de docente, origen=profes o nada no son un anuncio', () => {
    expect(esOrigenDeAnuncio({ origen: 'wa' })).toBe(false)
    expect(esOrigenDeAnuncio({ ref: 'MARTA-1' })).toBe(false)
    expect(esOrigenDeAnuncio({ origen: 'profes' })).toBe(false)
    expect(esOrigenDeAnuncio(undefined)).toBe(false)
  })
})

describe('pixelPermitido: página × sesión × origen (BU1, C16)', () => {
  const caso = (pagina: PaginaConPixel, sesion: SesionParaPixel, params?: Record<string, string>) => pixelPermitido({ pagina, sesion, params })

  it('/profes: sin sesión y docente sí; alumno e invitado no', () => {
    expect(SESIONES.map((s) => caso('profes', s))).toEqual([true, false, false, true])
  })

  it('/sign-in: sin origen del embudo en la URL, nunca, con ninguna sesión', () => {
    expect(SESIONES.map((s) => caso('sign-in', s))).toEqual([false, false, false, false])
    expect(SESIONES.map((s) => caso('sign-in', s, { origen: 'wa' }))).toEqual([false, false, false, false])
  })
  it('/sign-in: con origen=profes o el origen del anuncio en la URL, solo sin sesión', () => {
    expect(SESIONES.map((s) => caso('sign-in', s, { origen: 'profes' }))).toEqual([true, false, false, false])
    expect(SESIONES.map((s) => caso('sign-in', s, { origen: 'meta', ref: 'AD-X1' }))).toEqual([true, false, false, false])
  })

  it('/precios: sin ?para=profes, nunca; tampoco con el origen de un anuncio en la URL', () => {
    expect(SESIONES.map((s) => caso('precios', s))).toEqual([false, false, false, false])
    expect(SESIONES.map((s) => caso('precios', s, { origen: 'meta', ref: 'AD-X1', utm_source: 'meta' }))).toEqual([false, false, false, false])
  })
  it('/precios: con ?para=profes, sin sesión y docente; alumno e invitado no', () => {
    expect(SESIONES.map((s) => caso('precios', s, { para: 'profes' }))).toEqual([true, false, false, true])
  })

  it('alumno e invitado nunca, en ninguna página ni con ningún parámetro', () => {
    for (const pagina of ['profes', 'sign-in', 'precios'] as const)
      for (const sesion of ['alumno', 'invitado'] as const)
        expect(caso(pagina, sesion, { origen: 'profes', para: 'profes', utm_source: 'meta' })).toBe(false)
  })
})

describe('la marca sin píxel de /profes (BU1)', () => {
  it('el proxy la pone para alumno e invitado, la borra para un docente y no toca a quien no tiene sesión', () => {
    expect(accionDeLaMarca('alumno', false)).toBe('poner')
    expect(accionDeLaMarca('invitado', false)).toBe('poner')
    expect(accionDeLaMarca('alumno', true)).toBeNull()
    expect(accionDeLaMarca('docente', true)).toBe('borrar')
    expect(accionDeLaMarca('docente', false)).toBeNull()
    expect(accionDeLaMarca('ninguna', true)).toBeNull()
    expect(accionDeLaMarca('ninguna', false)).toBeNull()
  })
  it('se lee de document.cookie', () => {
    expect(hayMarcaSinPixel(`a=1; ${COOKIE_SIN_PIXEL}=1; b=2`)).toBe(true)
    expect(hayMarcaSinPixel(`${COOKIE_SIN_PIXEL}=0`)).toBe(false)
    expect(hayMarcaSinPixel('')).toBe(false)
    expect(hayMarcaSinPixel(null)).toBe(false)
  })
})

describe('aplicarMarcaSinPixel: el cableado del proxy (BU1)', () => {
  const llamadas: { nombre: string; valor: string; op: Record<string, unknown> }[] = []
  const res = { cookies: { set: (nombre: string, valor: string, op: Record<string, unknown>) => void llamadas.push({ nombre, valor, op }) } }
  const base = { hayCookieDeInvitado: false, hayMarca: false, https: true }
  const aplicar = (p: Partial<Parameters<typeof aplicarMarcaSinPixel>[1]>) => {
    llamadas.length = 0
    return aplicarMarcaSinPixel(res, { ...base, ...p })
  }

  it('un alumno con sesión pone la marca', () => {
    expect(aplicar({ user: { role: 'ALUMNO' } })).toBe('poner')
    expect(llamadas).toHaveLength(1)
    expect(llamadas[0]).toMatchObject({ nombre: COOKIE_SIN_PIXEL, valor: '1', op: { path: '/', sameSite: 'lax', secure: true, httpOnly: false } })
    expect(Number(llamadas[0].op.maxAge)).toBeGreaterThan(0)
  })
  it('un invitado (cookie de invitado, sin sesión) pone la marca', () => {
    expect(aplicar({ hayCookieDeInvitado: true })).toBe('poner')
    expect(llamadas[0]).toMatchObject({ nombre: COOKIE_SIN_PIXEL, valor: '1' })
  })
  it('alumno o invitado con la marca ya puesta no la vuelven a escribir', () => {
    expect(aplicar({ user: { role: 'ALUMNO' }, hayMarca: true })).toBeNull()
    expect(llamadas).toHaveLength(0)
  })
  it('un docente la borra, con los mismos atributos con que se puso', () => {
    aplicar({ user: { role: 'ALUMNO' }, https: false })
    const puesta = llamadas[0].op
    expect(aplicar({ user: { role: 'DOCENTE' }, hayMarca: true, https: false })).toBe('borrar')
    const borrada = llamadas[0]
    expect(borrada).toMatchObject({ nombre: COOKIE_SIN_PIXEL, valor: '' })
    expect(borrada.op).toMatchObject({ maxAge: 0 })
    for (const k of ['path', 'sameSite', 'secure', 'httpOnly']) expect(borrada.op[k], k).toBe(puesta[k])
  })
  it('un docente sin marca no escribe nada', () => {
    expect(aplicar({ user: { role: 'DOCENTE' } })).toBeNull()
    expect(llamadas).toHaveLength(0)
  })
  it('sin sesión no toca la marca, la tenga o no', () => {
    expect(aplicar({})).toBeNull()
    expect(aplicar({ hayMarca: true })).toBeNull()
    expect(llamadas).toHaveLength(0)
  })
  it('una sesión sin rol cuenta como alumno (lado seguro)', () => {
    expect(aplicar({ user: { role: null } })).toBe('poner')
  })
})

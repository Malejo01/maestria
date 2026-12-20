import { describe, expect, it } from 'vitest'
import {
  accionDeLaMarca,
  COOKIE_SIN_PIXEL,
  esOrigenDeAnuncio,
  hayMarcaSinPixel,
  pixelPermitido,
  sesionParaPixel,
  type PaginaConPixel,
  type SesionParaPixel,
} from './pixel-guardia'

const SESIONES: SesionParaPixel[] = ['ninguna', 'alumno', 'invitado', 'docente']
const ANUNCIO = 'meta|AD-PRUEBA|2026-12-20'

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
  it('reconoce origen=meta, una campaña AD- y un utm_source de Meta, en la URL o en la cookie', () => {
    expect(esOrigenDeAnuncio(null, new URLSearchParams('origen=meta'))).toBe(true)
    expect(esOrigenDeAnuncio(null, { ref: 'AD-X1' })).toBe(true)
    expect(esOrigenDeAnuncio(null, { utm_source: 'facebook' })).toBe(true)
    expect(esOrigenDeAnuncio(ANUNCIO)).toBe(true)
    expect(esOrigenDeAnuncio('meta||2026-12-20|instagram|paid|c1|a1-x')).toBe(true)
  })
  it('un canal orgánico, un código de docente o nada no son un anuncio', () => {
    expect(esOrigenDeAnuncio('ig||2026-12-20')).toBe(false)
    expect(esOrigenDeAnuncio('|MARTA-1|2026-12-20')).toBe(false)
    expect(esOrigenDeAnuncio(null, { origen: 'wa' })).toBe(false)
    expect(esOrigenDeAnuncio(undefined, undefined)).toBe(false)
    expect(esOrigenDeAnuncio('basura')).toBe(false)
  })
})

describe('pixelPermitido: página × sesión × origen (BU1, C16)', () => {
  const caso = (pagina: PaginaConPixel, sesion: SesionParaPixel, extra: { params?: Record<string, string>; cookieDeOrigen?: string } = {}) =>
    pixelPermitido({ pagina, sesion, ...extra })

  it('/profes: sin sesión y docente sí; alumno e invitado no', () => {
    expect(SESIONES.map((s) => caso('profes', s))).toEqual([true, false, false, true])
  })

  it('/sign-in: sin origen del embudo, nunca, con ninguna sesión', () => {
    expect(SESIONES.map((s) => caso('sign-in', s))).toEqual([false, false, false, false])
    expect(SESIONES.map((s) => caso('sign-in', s, { params: { origen: 'wa' } }))).toEqual([false, false, false, false])
  })
  it('/sign-in: con origen=profes o con la cookie del anuncio, solo sin sesión', () => {
    expect(SESIONES.map((s) => caso('sign-in', s, { params: { origen: 'profes' } }))).toEqual([true, false, false, false])
    expect(SESIONES.map((s) => caso('sign-in', s, { cookieDeOrigen: ANUNCIO }))).toEqual([true, false, false, false])
    expect(SESIONES.map((s) => caso('sign-in', s, { params: { origen: 'meta', ref: 'AD-X1' } }))).toEqual([true, false, false, false])
  })

  it('/precios: sin origen del embudo, nunca', () => {
    expect(SESIONES.map((s) => caso('precios', s))).toEqual([false, false, false, false])
    expect(SESIONES.map((s) => caso('precios', s, { cookieDeOrigen: 'ig||2026-12-20' }))).toEqual([false, false, false, false])
  })
  it('/precios: con ?para=profes o la cookie del anuncio, sin sesión y docente; alumno e invitado no', () => {
    expect(SESIONES.map((s) => caso('precios', s, { params: { para: 'profes' } }))).toEqual([true, false, false, true])
    expect(SESIONES.map((s) => caso('precios', s, { cookieDeOrigen: ANUNCIO }))).toEqual([true, false, false, true])
  })

  it('alumno e invitado nunca, en ninguna página ni con ningún origen', () => {
    for (const pagina of ['profes', 'sign-in', 'precios'] as const)
      for (const sesion of ['alumno', 'invitado'] as const)
        expect(caso(pagina, sesion, { params: { origen: 'profes', para: 'profes', utm_source: 'meta' }, cookieDeOrigen: ANUNCIO })).toBe(false)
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

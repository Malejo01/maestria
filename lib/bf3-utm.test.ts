import { describe, expect, it } from 'vitest'
import { cookieAGuardar, cookieDeOrigen, leerCookieDeOrigen, normalizarUtm, origenDeLaUrl } from './origen'
import { datosDeRegistroDeLaCookie } from './hitos'
import { coincideConElFiltro, filtrarPorIds, filtroDeLaUrl, hayFiltro, queryDelFiltro, SIN_FILTRO } from './embudo-filtro'

const hoy = new Date('2026-12-09T15:00:00Z')
const q = (s: string) => new URLSearchParams(s)
const LINK = 'utm_source=instagram&utm_medium=paid&utm_campaign=prueba1&utm_content=Anuncio_A'

describe('BF3 · utm_content', () => {
  it('se normaliza como las otras UTM', () => {
    expect(normalizarUtm('Anuncio_A')).toBe('anuncio_a')
    expect(normalizarUtm('<script>')).toBeNull()
    expect(normalizarUtm('a'.repeat(61))).toBeNull()
  })
  it('lo lee la URL junto a las otras tres', () => {
    expect(origenDeLaUrl(q(LINK))).toEqual({
      origen: 'meta', ref: null, utmSource: 'instagram', utmMedium: 'paid', utmCampaign: 'prueba1', utmContent: 'anuncio_a',
    })
  })
  it('sólo utm_content ya es una visita con origen guardable', () => {
    expect(origenDeLaUrl(q('utm_content=x'))).toEqual({ origen: null, ref: null, utmContent: 'x' })
    expect(origenDeLaUrl(q('utm_content=<x>'))).toBeNull()
  })
  it('la cookie lleva las cuatro UTM y se lee de vuelta', () => {
    const valor = cookieAGuardar(undefined, q(LINK), hoy)!
    expect(valor).toBe('meta||2026-12-09|instagram|paid|prueba1|anuncio_a')
    expect(leerCookieDeOrigen(valor)).toMatchObject({ origen: 'meta', utmSource: 'instagram', utmMedium: 'paid', utmCampaign: 'prueba1', utmContent: 'anuncio_a' })
    // sobrevive al encode de la cookie
    expect(leerCookieDeOrigen(encodeURIComponent(valor))?.utmContent).toBe('anuncio_a')
  })
  it('una cookie vieja (3 o 6 campos) se sigue leyendo, sin anuncio', () => {
    expect(leerCookieDeOrigen('wa|MAURO|2026-11-23')?.utmContent).toBeUndefined()
    const seis = leerCookieDeOrigen('meta|AD-X|2026-12-07|meta|cpc|ad-x')
    expect(seis?.utmCampaign).toBe('ad-x')
    expect(seis?.utmContent).toBeUndefined()
  })
  it('sólo utm_content: la cookie lo guarda', () => {
    const o = origenDeLaUrl(q('utm_content=x'))!
    expect(cookieDeOrigen(o, hoy)).toBe('||2026-12-09||||x')
    expect(leerCookieDeOrigen(cookieDeOrigen(o, hoy))?.utmContent).toBe('x')
  })
  it('la primera visita no se pisa', () => {
    const primera = cookieAGuardar(undefined, q('origen=ig&utm_campaign=uno&utm_content=a'), hoy)!
    expect(cookieAGuardar(primera, q('utm_source=meta&utm_campaign=dos&utm_content=b'), hoy)).toBeNull()
    expect(leerCookieDeOrigen(primera)).toMatchObject({ utmCampaign: 'uno', utmContent: 'a' })
  })
  it('el hito de registro lleva las cuatro UTM', () => {
    const o = leerCookieDeOrigen(cookieAGuardar(undefined, q(LINK), hoy))
    expect(datosDeRegistroDeLaCookie(o)).toEqual({
      canal: 'meta', ref: null, utmSource: 'instagram', utmMedium: 'paid', utmCampaign: 'prueba1', utmContent: 'anuncio_a',
    })
  })
})

describe('BF3 · el filtro del embudo', () => {
  it('lee campana y anuncio de la URL, normalizados', () => {
    expect(filtroDeLaUrl({ campana: 'Prueba1', anuncio: 'Anuncio_A' })).toEqual({ campana: 'prueba1', anuncio: 'anuncio_a' })
    expect(filtroDeLaUrl(q('campana=prueba1'))).toEqual({ campana: 'prueba1', anuncio: null })
    expect(filtroDeLaUrl({ campana: ['a', 'b'] })).toEqual({ campana: 'a', anuncio: null })
  })
  it('un valor inválido o vacío es sin filtro', () => {
    expect(filtroDeLaUrl({ campana: '', anuncio: "x'; drop" })).toEqual(SIN_FILTRO)
    expect(hayFiltro(SIN_FILTRO)).toBe(false)
    expect(hayFiltro({ campana: null, anuncio: 'a' })).toBe(true)
  })
  it('arma la query para compartir el link', () => {
    expect(queryDelFiltro({ campana: 'p1', anuncio: 'a' })).toBe('campana=p1&anuncio=a')
    expect(queryDelFiltro(SIN_FILTRO)).toBe('')
  })
  it('coincide por campaña, por anuncio o por los dos', () => {
    const r = { utmCampaign: 'p1', utmContent: 'a' }
    expect(coincideConElFiltro(r, SIN_FILTRO)).toBe(true)
    expect(coincideConElFiltro(r, { campana: 'p1', anuncio: null })).toBe(true)
    expect(coincideConElFiltro(r, { campana: 'p1', anuncio: 'b' })).toBe(false)
    expect(coincideConElFiltro({ utmCampaign: null, utmContent: null }, { campana: 'p1', anuncio: null })).toBe(false)
  })
  it('filtrarPorIds: null deja todo; un set deja sólo los suyos', () => {
    const l = [{ id: 'a' }, { id: 'b' }, { id: undefined }]
    expect(filtrarPorIds(l, (x) => x.id, null)).toHaveLength(3)
    expect(filtrarPorIds(l, (x) => x.id, new Set(['b']))).toEqual([{ id: 'b' }])
    expect(filtrarPorIds(l, (x) => x.id, new Set())).toEqual([])
  })
})

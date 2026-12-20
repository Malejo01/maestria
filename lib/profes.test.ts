import { describe, expect, it } from 'vitest'
import { anguloDeLaUrl, ANGULOS, esAngulo, linkParaEmpezar, pantallasDelAngulo, reescrituraDeProfes } from './profes'

const q = (s: string) => new URLSearchParams(s)
const leer = (href: string) => new URL(href, 'https://x.test').searchParams

describe('linkParaEmpezar (AA3)', () => {
  it('va al ingreso del docente y vuelve al panel, sin fijar la modalidad (BJ1: la bienvenida la pregunta)', () => {
    expect(linkParaEmpezar(null)).toBe('/sign-in?rol=docente&callbackUrl=%2Fteacher&origen=profes')
    expect(leer(linkParaEmpezar(q('origen=meta&modalidad=particular'))).get('modalidad')).toBeNull()
  })

  it('conserva origen y ref del anuncio', () => {
    const p = leer(linkParaEmpezar(q('origen=meta&ref=AD-prueba')))
    expect(p.get('rol')).toBe('docente')
    expect(p.get('callbackUrl')).toBe('/teacher')
    expect(p.get('origen')).toBe('meta')
    expect(p.get('ref')).toBe('AD-PRUEBA')
  })

  it('conserva también un referido de un docente', () => {
    expect(leer(linkParaEmpezar(q('origen=wa&ref=silvina-ab12'))).get('ref')).toBe('SILVINA-AB12')
  })

  it('no pasa basura: un ref o un canal raros se caen, y el destino no se puede cambiar', () => {
    const p = leer(linkParaEmpezar(q('origen=<b>x</b>&ref=<script>&callbackUrl=https://malo.test')))
    expect(p.get('origen')).toBe('profes') // el canal raro se cae; queda el del embudo (BU1)
    expect(p.get('ref')).toBeNull()
    expect(p.get('callbackUrl')).toBe('/teacher')
  })
})

describe('anguloDeLaUrl (BU2)', () => {
  it('lee el prefijo de utm_content de las 12 UTM del kit', () => {
    const kit: Record<string, string> = {
      'a1-falta-feed45': 'a1', 'a1-falta-story916': 'a1', 'a2-revisas-feed45': 'a2', 'a2-revisas-story916': 'a2',
      'a3-lunes-feed45': 'a3', 'a3-lunes-story916': 'a3',
    }
    for (const [contenido, angulo] of Object.entries(kit)) {
      expect(anguloDeLaUrl(q(`utm_source=instagram&utm_medium=paid&utm_campaign=profes-2026-12&utm_content=${contenido}`))).toBe(angulo)
    }
  })

  it('acepta mayúsculas, el ángulo solo y ?a=1|2|3', () => {
    expect(anguloDeLaUrl(q('utm_content=A2-Revisas'))).toBe('a2')
    expect(anguloDeLaUrl(q('utm_content=a3'))).toBe('a3')
    expect(anguloDeLaUrl(q('a=1'))).toBe('a1')
    expect(anguloDeLaUrl(q('a=3'))).toBe('a3')
  })

  it('?a= manda sobre utm_content', () => {
    expect(anguloDeLaUrl(q('a=2&utm_content=a1-falta-feed45'))).toBe('a2')
  })

  it('sin ángulo reconocible, null: la página de siempre', () => {
    for (const s of ['', 'origen=meta&ref=AD-prueba', 'a=4', 'a=0', 'a=', 'a=uno', 'utm_content=a4-x', 'utm_content=a12-x', 'utm_content=a1x', 'utm_content=banner-a1', 'utm_content=', 'utm_content=%3Cscript%3E']) {
      expect(anguloDeLaUrl(q(s)), s).toBeNull()
    }
    expect(anguloDeLaUrl(null)).toBeNull()
    expect(anguloDeLaUrl(undefined)).toBeNull()
  })

  it('esAngulo y la lista', () => {
    expect([...ANGULOS]).toEqual(['a1', 'a2', 'a3'])
    expect(esAngulo('a2')).toBe(true)
    expect(esAngulo('a4')).toBe(false)
    expect(esAngulo(undefined)).toBe(false)
  })
})

describe('reescrituraDeProfes (BU2)', () => {
  it('solo /profes y con ángulo', () => {
    expect(reescrituraDeProfes('/profes', q('utm_content=a1-falta-feed45'))).toBe('/profes/a1')
    expect(reescrituraDeProfes('/profes/', q('a=3'))).toBe('/profes/a3')
    expect(reescrituraDeProfes('/profes', q('origen=meta'))).toBeNull()
    expect(reescrituraDeProfes('/profes', null)).toBeNull()
  })
  it('no toca otras rutas, ni las variantes mismas ni sus hijas (sin bucles)', () => {
    for (const ruta of ['/precios', '/sign-in', '/', '/profes/a1', '/profes/a2/', '/profes/opengraph-image', '/profesores']) {
      expect(reescrituraDeProfes(ruta, q('utm_content=a1-x&a=2')), ruta).toBeNull()
    }
  })
})

describe('pantallasDelAngulo (BU2)', () => {
  it('siempre las tres, y la del ángulo 2 (revisión) va primero', () => {
    for (const a of [null, undefined, ...ANGULOS]) expect([...pantallasDelAngulo(a)].sort()).toEqual(['enVivo', 'paraHoy', 'revision'])
    expect(pantallasDelAngulo('a2')[0]).toBe('revision')
    expect(pantallasDelAngulo(null)[0]).toBe('paraHoy')
    expect(pantallasDelAngulo('a3')[0]).toBe('paraHoy')
  })
})

describe('linkParaEmpezar y el píxel (BU1, C16)', () => {
  it('sin canal lleva origen=profes; con canal, el canal; el ref siempre se conserva', () => {
    expect(leer(linkParaEmpezar(q(''))).get('origen')).toBe('profes')
    expect(leer(linkParaEmpezar(q('utm_content=a1-x'))).get('origen')).toBe('profes')
    expect(leer(linkParaEmpezar(q('origen=meta&ref=AD-prueba'))).get('origen')).toBe('meta')
    const p = leer(linkParaEmpezar(q('ref=silvina-ab12')))
    expect(p.get('origen')).toBe('profes')
    expect(p.get('ref')).toBe('SILVINA-AB12')
  })
})

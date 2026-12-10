import { describe, expect, it } from 'vitest'
import { esRutaPublica } from './rutas-publicas'

describe('esRutaPublica', () => {
  it('BF1: las imágenes para compartir de /, /profes y /precios', () => {
    for (const ruta of ['/opengraph-image', '/twitter-image', '/profes/opengraph-image', '/profes/twitter-image', '/precios/opengraph-image', '/precios/twitter-image']) {
      expect(esRutaPublica(ruta)).toBe(true)
    }
  })
  it('precios y los legales se ven sin cuenta', () => {
    for (const ruta of ['/precios', '/terminos', '/privacidad', '/', '/sign-in', '/aula/ABC234', '/api/quiz/pista', '/history']) {
      expect(esRutaPublica(ruta)).toBe(true)
    }
  })

  it('BI4: /preparar (con o sin código) se ve sin cuenta', () => {
    expect(esRutaPublica('/preparar')).toBe(true)
    expect(esRutaPublica('/preparar/')).toBe(true)
    expect(esRutaPublica('/prepararme')).toBe(false)
  })

  it('el panel, el admin y la API del docente piden sesión', () => {
    for (const ruta of ['/teacher', '/admin/planes', '/api/teacher/plan', '/preciosos']) {
      expect(esRutaPublica(ruta)).toBe(false)
    }
  })
})

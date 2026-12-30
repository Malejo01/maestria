import { describe, expect, it } from 'vitest'
import { resumir, rutasDelAnuncio, soloLocal, tablaMarkdown } from './anuncios.mjs'

const corrida = (lcp: number, extra = {}) => ({ status: 200, final: '/profes', fcp: 800, lcp, cls: 0.01, tbt: 50, kb: 500, js: 200, meta: 0, elemento: 'h1', ...extra })

describe('medir las páginas de anuncio', () => {
  it('las rutas llevan las UTM, y la portada del portal solo con su slug', () => {
    const rutas = rutasDelAnuncio()
    for (const r of ['/', '/profes', '/profes/a1', '/profes/a2', '/profes/a3', '/alumnos', '/institutos', '/cursos', '/preparar', '/sign-in']) {
      expect(rutas.some((u) => u.split('?')[0] === r)).toBe(true)
    }
    expect(rutas.every((u) => u.includes('utm_source=instagram'))).toBe(true)
    expect(rutas.some((u) => u.startsWith('/i/'))).toBe(false)
    expect(rutasDelAnuncio('demo').some((u) => u.startsWith('/i/demo?'))).toBe(true)
  })

  it('la mediana, y el veredicto: LCP, CLS, respuesta y redirección', () => {
    expect(resumir('/profes', [corrida(3000), corrida(1200), corrida(2000)])).toMatchObject({ lcp: 2000, peor: 3000, avisos: [] })
    expect(resumir('/profes', [corrida(2600, { cls: 0.2 })]).avisos).toEqual(['LCP', 'CLS'])
    expect(resumir('/sign-in?x=1', [corrida(100, { status: 404, final: '/' })]).avisos).toEqual(['HTTP 404', 'redirige a /'])
  })

  it('un pedido a Meta en cualquier corrida se ve', () => {
    expect(resumir('/profes', [corrida(100), corrida(100, { meta: 1 })]).meta).toBe(1)
  })

  it('la tabla es markdown, una fila por ruta y sin las UTM', () => {
    const t = tablaMarkdown('390', [resumir('/profes?utm_source=instagram', [corrida(1000, { final: '/profes', elemento: 'h1 «a|b»' })])])
    expect(t.split('\n')[0]).toBe('### 390')
    expect(t).toContain('| /profes | 1000 |')
    expect(t).not.toContain('utm_')
    expect(t).toContain('a\\|b')
  })

  it('solo se mide contra esta máquina', () => {
    expect(soloLocal('http://localhost:3200/')).toBe('http://localhost:3200')
    expect(() => soloLocal('https://maestria.example.com')).toThrow()
  })
})

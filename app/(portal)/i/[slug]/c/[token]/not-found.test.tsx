import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

let params: Record<string, string> = { slug: 'instituto-demo' }
vi.mock('next/navigation', () => ({ useParams: () => params }))

import LinkDeCursoQueNoSirve, { metadata } from './not-found'

const dibujar = () => renderToStaticMarkup(<LinkDeCursoQueNoSirve />)

describe('not-found del link de un curso (BZ5 · P1-4, DD3 · C245)', () => {
  it('«Este link no sirve», sin decir el motivo, con «Ir al inicio» que vuelve al instituto', () => {
    params = { slug: 'instituto-demo' }
    const html = dibujar()
    expect(html).toContain('Este link no sirve')
    expect(html).toContain('Puede haber vencido, haberse renovado o estar mal copiado. Pedile a tu docente un link nuevo.')
    // Antes (BZ5) exigía href="/"; DD3 lo sustituye por el portal del instituto del mismo link.
    expect(html).toContain('href="/i/instituto-demo"')
    expect(html).not.toContain('href="/"')
    expect(html).toContain('Ir al inicio')
    expect(html).toMatch(/<h1/)
  })

  it('sin slug, «Ir al inicio» sigue yendo a «/»', () => {
    params = {}
    expect(dibujar()).toContain('href="/"')
  })

  it('DD6 · «Ir al inicio» sigue siendo el botón principal (el Slot de Boton le pasa sus clases al enlace)', () => {
    params = { slug: 'instituto-demo' }
    const a = dibujar().match(/<a [^>]*href="\/i\/instituto-demo"[^>]*>/)?.[0] ?? ''
    expect(a).toContain('bg-accion')
    expect(a).toContain('min-h-11')
  })

  it('el metadata sigue en noindex', () => {
    expect(metadata.robots).toEqual({ index: false, follow: false })
    expect(metadata.title).toBe('Este link no sirve')
  })
})

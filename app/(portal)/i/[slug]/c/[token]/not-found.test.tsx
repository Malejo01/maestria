import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import LinkDeCursoQueNoSirve from './not-found'

describe('not-found del link de un curso (BZ5 · P1-4)', () => {
  it('«Este link no sirve», sin decir el motivo, con «Ir al inicio»', () => {
    const html = renderToStaticMarkup(<LinkDeCursoQueNoSirve />)
    expect(html).toContain('Este link no sirve')
    expect(html).toContain('Puede haber vencido, haberse renovado o estar mal copiado. Pedile a tu docente un link nuevo.')
    expect(html).toContain('href="/"')
    expect(html).toContain('Ir al inicio')
    expect(html).toMatch(/<h1/)
  })
})

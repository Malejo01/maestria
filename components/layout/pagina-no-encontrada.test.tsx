import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PaginaNoEncontrada } from './pagina-no-encontrada'

describe('BD10 · la 404', () => {
  it('está en castellano y el botón lleva al inicio que se le pasa', () => {
    const html = renderToStaticMarkup(<PaginaNoEncontrada inicio="/teacher" />)
    expect(html).toContain('No encontramos esta página')
    expect(html).toContain('Ir al inicio')
    expect(html).toMatch(/<a[^>]*href="\/teacher"[^>]*>Ir al inicio<\/a>/)
    expect(html).not.toMatch(/This page could not be found|404/)
  })
  it('sin sesión el enlace es «/»', () => {
    expect(renderToStaticMarkup(<PaginaNoEncontrada inicio="/" />)).toMatch(/href="\/"[^>]*>Ir al inicio/)
  })
})

// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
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

describe('LS228 · una sola landmark main', () => {
  it('sola (sin marco, también sin JavaScript) es la landmark main de la página', () => {
    expect(renderToStaticMarkup(<PaginaNoEncontrada inicio="/" />)).toMatch(/role="main"/)
    const { container } = render(<PaginaNoEncontrada inicio="/" />)
    expect(container.querySelectorAll('main, [role="main"]')).toHaveLength(1)
    cleanup()
  })
  it('adentro del caparazón (que ya tiene su main) no agrega otra', () => {
    const { container } = render(
      <main id="contenido">
        <PaginaNoEncontrada inicio="/teacher" />
      </main>,
    )
    expect(container.querySelectorAll('main, [role="main"]')).toHaveLength(1)
    expect(container.querySelector('main')?.id).toBe('contenido')
    cleanup()
  })
})

// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import PrivacidadPage from '@/app/(publica)/privacidad/page'
import TerminosPage from '@/app/(publica)/terminos/page'
import { LEGAL_CONTACT_EMAIL } from '@/lib/legal-config'

/** L16-b · C383: el correo de las páginas legales corta de línea en el celular. Solo cambia la clase: el texto queda igual. */
afterEach(cleanup)

describe.each([
  ['/terminos', TerminosPage],
  ['/privacidad', PrivacidadPage],
])('L16-b · %s', (_ruta, Pagina) => {
  it('el enlace del correo tiene break-all', () => {
    const { container } = render(createElement(Pagina))
    const enlaces = [...container.querySelectorAll(`a[href="mailto:${LEGAL_CONTACT_EMAIL}"]`)]
    expect(enlaces.length).toBeGreaterThan(0)
    for (const enlace of enlaces) expect(enlace.classList.contains('break-all')).toBe(true)
  })
})

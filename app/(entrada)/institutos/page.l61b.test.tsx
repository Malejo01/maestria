// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

import InstitutosPage, { dynamic, metadata, revalidate } from './page'
import { INSTITUTOS_LANDING as T } from '@/lib/textos'
import { esRutaPublica } from '@/lib/rutas-publicas'
import { pixelPermitido } from '@/lib/pixel-guardia'
import sitemap from '@/app/sitemap'
import { LEGAL_CONTACT_EMAIL } from '@/lib/legal-config'

/** L61-3 (M2) · /institutos: la página para directivos. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-01-10T12:00:00Z'))
  vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '+54 9 11 0000-0000')
  vi.stubEnv('MAESTRIA_PILOTO_GRATIS_HASTA', '2027-03-15')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe('/institutos (M2)', () => {
  it('estática (se rehace cada hora), pública y en el sitemap', async () => {
    expect(dynamic).toBe('force-static')
    expect(revalidate).toBe(3600)
    expect(esRutaPublica('/institutos')).toBe(true)
    expect((await sitemap()).some((e) => e.url.endsWith('/institutos'))).toBe(true)
  })

  it('el mensaje y un solo enlace, a WhatsApp', () => {
    const { container } = render(<InstitutosPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Gratis para el instituto; tus alumnos practican con tu programa' })).toBeTruthy()
    expect(container.querySelectorAll('a')).toHaveLength(1)
    expect(screen.queryByRole('button')).toBeNull()
    const link = new URL(container.querySelector('a')!.getAttribute('href')!)
    expect(link.origin + link.pathname).toBe('https://wa.me/5491100000000')
    expect(link.searchParams.get('text')).toBe(T.mensajeWhatsApp)
  })

  it('el piloto con su fecha, mientras dura', () => {
    render(<InstitutosPage />)
    expect(screen.getByText(T.piloto('15/3'))).toBeTruthy()
    cleanup()
    vi.setSystemTime(new Date('2027-03-16T12:00:00Z'))
    const { container } = render(<InstitutosPage />)
    expect(container.textContent).not.toContain('15/3')
  })

  it('sin la variable del número, el botón escribe al mail de contacto y no manda al alta de docente (ux68)', () => {
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '')
    const { container } = render(<InstitutosPage />)
    expect(container.querySelectorAll('a')).toHaveLength(1)
    const link = screen.getByRole('link', { name: 'Escribinos por email' })
    expect(link.getAttribute('href')).toBe(`mailto:${LEGAL_CONTACT_EMAIL}?subject=${encodeURIComponent(T.asuntoDelEmail)}`)
    expect(container.innerHTML).not.toContain('/sign-in')
    expect(screen.getByText(LEGAL_CONTACT_EMAIL)).toBeTruthy()
  })

  it('metadata y Open Graph', () => {
    expect(metadata.alternates?.canonical).toBe('/institutos')
    expect(metadata.openGraph).toMatchObject({ url: '/institutos', title: T.titulo, description: T.descripcion })
    expect(metadata.twitter).toMatchObject({ title: T.titulo })
  })

  it.each(['ninguna', 'docente', 'alumno', 'invitado'] as const)('sin píxel, sesión %s, aunque venga de un anuncio', (sesion) => {
    expect(pixelPermitido({ pagina: 'institutos', sesion, params: new URLSearchParams('origen=meta&utm_source=instagram') })).toBe(false)
  })

  it('ni la página ni su componente importan el píxel, ni traen un número escrito', () => {
    for (const f of ['app/(entrada)/institutos/page.tsx', 'components/institutos/pagina-institutos.tsx']) {
      const fuente = readFileSync(f, 'utf8')
      expect(fuente, f).not.toMatch(/pixel-de-meta|aviso-de-cookies|META_PIXEL/)
      expect(fuente, f).not.toMatch(/wa\.me|\d{8,}/)
    }
  })
})

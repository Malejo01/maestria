// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const { busqueda } = vi.hoisted(() => ({ busqueda: { valor: '' } }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(busqueda.valor) }))

import InstitutosPage, { dynamic, metadata, revalidate } from './page'
import { INSTITUTOS_LANDING as T } from '@/lib/textos'
import { esRutaPublica } from '@/lib/rutas-publicas'
import { pixelPermitido } from '@/lib/pixel-guardia'
import sitemap from '@/app/sitemap'
import { origenDeLaUrl } from '@/lib/origen'

/** L61-3 (M2) · /institutos: la página para directivos. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-01-10T12:00:00Z'))
  vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '+54 9 11 0000-0000')
  vi.stubEnv('MAESTRIA_PILOTO_GRATIS_HASTA', '2027-03-15')
})
afterEach(() => {
  cleanup()
  busqueda.valor = ''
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
    expect(screen.queryByText(T.loActivamosNosotros)).toBeNull()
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

  it('sin la variable del número, el botón va al alta de docente con origen=institutos', () => {
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '')
    const { container } = render(<InstitutosPage />)
    expect(container.querySelectorAll('a')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Probalo con tu equipo' })).toBeTruthy()
    // ux68: y debajo, cómo se activa lo del instituto.
    expect(screen.getByText(T.loActivamosNosotros)).toBeTruthy()
    const link = new URL(container.querySelector('a')!.getAttribute('href')!, 'https://x.test')
    expect(link.pathname).toBe('/sign-in')
    expect(Object.fromEntries(link.searchParams)).toEqual({ rol: 'docente', callbackUrl: '/teacher', origen: 'institutos' })
  })

  it('ese botón lleva las UTM, y origen=institutos no cuenta como canal', () => {
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '')
    busqueda.valor = 'utm_source=instagram&utm_campaign=directivos&otra=no'
    const { container } = render(<InstitutosPage />)
    const q = new URL(container.querySelector('a')!.getAttribute('href')!, 'https://x.test').searchParams
    expect([q.get('origen'), q.get('utm_source'), q.get('utm_campaign'), q.has('otra')]).toEqual(['institutos', 'instagram', 'directivos', false])
    expect(origenDeLaUrl(q)?.origen).toBe('meta')
    expect(origenDeLaUrl(new URLSearchParams('origen=institutos'))).toBeNull()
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
    for (const f of ['app/(entrada)/institutos/page.tsx', 'components/institutos/pagina-institutos.tsx', 'components/institutos/empezar-institutos.tsx']) {
      const fuente = readFileSync(f, 'utf8')
      expect(fuente, f).not.toMatch(/pixel-de-meta|aviso-de-cookies|META_PIXEL/)
      expect(fuente, f).not.toMatch(/wa\.me|\d{8,}/)
    }
  })
})

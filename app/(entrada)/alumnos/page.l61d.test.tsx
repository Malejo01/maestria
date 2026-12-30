// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const { params } = vi.hoisted(() => ({ params: { valor: new URLSearchParams() } }))
vi.mock('next/navigation', () => ({ useSearchParams: () => params.valor }))

import AlumnosPage, { dynamic, metadata } from './page'
import { ALUMNOS_LANDING as T } from '@/lib/textos'
import { GRATIS } from '@/lib/autodidacta'
import { esRutaPublica } from '@/lib/rutas-publicas'
import sitemap from '@/app/sitemap'

/** L61-2 (M2) · /alumnos: la página del autodidacta que llega de un anuncio. */
beforeEach(() => {
  params.valor = new URLSearchParams()
})
afterEach(cleanup)

const link = () => new URL(screen.getByRole('link', { name: T.empezar }).getAttribute('href')!, 'https://x.test')

describe('/alumnos (M2)', () => {
  it('estática, pública y en el sitemap', async () => {
    expect(dynamic).toBe('force-static')
    expect(esRutaPublica('/alumnos')).toBe(true)
    expect((await sitemap()).some((e) => e.url.endsWith('/alumnos'))).toBe(true)
  })

  it('el título, tres pasos y un solo botón', () => {
    const { container } = render(<AlumnosPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Subí el programa de tu materia y preparate tema por tema' })).toBeTruthy()
    expect(container.querySelectorAll('ol > li')).toHaveLength(3)
    expect(container.querySelectorAll('a')).toHaveLength(1)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('el botón va al ingreso de alumno que vuelve a /preparar, con origen, ref y las UTM', () => {
    params.valor = new URLSearchParams('origen=meta&ref=AD-prueba&utm_source=ig&utm_medium=paid&utm_campaign=enero&utm_content=m2-a&otra=1')
    render(<AlumnosPage />)
    const url = link()
    expect(url.pathname).toBe('/sign-in')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      rol: 'alumno', callbackUrl: '/preparar', origen: 'meta', ref: 'AD-PRUEBA',
      utm_source: 'ig', utm_medium: 'paid', utm_campaign: 'enero', utm_content: 'm2-a',
    })
  })

  it('sin nada en la URL, no inventa un origen', () => {
    render(<AlumnosPage />)
    expect([...link().searchParams.keys()]).toEqual(['rol', 'callbackUrl'])
  })

  it('el cupo gratis sale del código, sin precios', () => {
    const { container } = render(<AlumnosPage />)
    expect([GRATIS.diagnostico, GRATIS.practica]).toEqual([1, 2])
    expect(screen.getByText('En cada materia, gratis: 1 diagnóstico y 2 prácticas.')).toBeTruthy()
    expect(container.textContent).not.toMatch(/\$|precio|pesos/i)
  })

  it('metadata y Open Graph', () => {
    expect(metadata.alternates?.canonical).toBe('/alumnos')
    expect(metadata.openGraph).toMatchObject({ url: '/alumnos', title: T.titulo, description: T.descripcion })
    expect(metadata.twitter).toMatchObject({ title: T.titulo })
  })

  it('sin píxel (C16): ni la página ni su componente lo importan', () => {
    for (const f of ['app/(entrada)/alumnos/page.tsx', 'components/alumnos/pagina-alumnos.tsx', 'components/alumnos/empezar-alumnos.tsx']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/pixel-de-meta|aviso-de-cookies|META_PIXEL/)
    }
  })
})

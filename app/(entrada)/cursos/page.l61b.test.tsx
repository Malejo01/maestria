// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const { busqueda } = vi.hoisted(() => ({ busqueda: { valor: '' } }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(busqueda.valor) }))

import CursosPage, { dynamic, metadata } from './page'
import { CURSOS_LANDING as T } from '@/lib/textos'
import { linkParaElCurso } from '@/lib/cursos-landing'
import { origenDeLaUrl } from '@/lib/origen'
import { alumnosMaximosPorCurso } from '@/lib/planes'
import { esRutaPublica } from '@/lib/rutas-publicas'
import { pixelPermitido } from '@/lib/pixel-guardia'
import sitemap from '@/app/sitemap'

/** L61-4 (M2) · /cursos: la página para la docente de secundaria con un curso. */
afterEach(() => {
  cleanup()
  busqueda.valor = ''
})

const enlace = (container: HTMLElement) => new URL(container.querySelector('a')!.getAttribute('href')!, 'https://x.test')

describe('/cursos (M2)', () => {
  it('estática, pública y en el sitemap', async () => {
    expect(dynamic).toBe('force-static')
    expect(esRutaPublica('/cursos')).toBe(true)
    expect((await sitemap()).some((e) => e.url.endsWith('/cursos'))).toBe(true)
  })

  it('el título y un solo botón, al alta de docente con origen=cursos', () => {
    const { container } = render(<CursosPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Armá la práctica de tu curso con el programa' })).toBeTruthy()
    expect(container.querySelectorAll('a')).toHaveLength(1)
    expect(screen.queryByRole('button')).toBeNull()
    const link = enlace(container)
    expect(link.pathname).toBe('/sign-in')
    expect(Object.fromEntries(link.searchParams)).toEqual({ rol: 'docente', callbackUrl: '/teacher', origen: 'cursos', modalidad: 'curso' })
  })

  it('lleva las UTM, y el canal de la URL si trae uno', () => {
    busqueda.valor = 'origen=meta&utm_source=instagram&utm_campaign=verano&utm_content=c1&otra=no'
    const { container } = render(<CursosPage />)
    const q = enlace(container).searchParams
    expect(q.get('origen')).toBe('meta')
    expect(q.get('utm_source')).toBe('instagram')
    expect(q.get('utm_campaign')).toBe('verano')
    expect(q.get('utm_content')).toBe('c1')
    expect(q.has('otra')).toBe(false)
  })

  it('origen=cursos es una marca, no un canal: no tapa el anuncio de las UTM ni cuenta como «otro»', () => {
    expect(origenDeLaUrl(new URLSearchParams(linkParaElCurso(null).split('?')[1]))).toBeNull()
    expect(origenDeLaUrl(new URLSearchParams('origen=cursos&utm_source=instagram'))?.origen).toBe('meta')
  })

  it('solo lo del plan Aula, con el tope de lib/planes y sin precios ni ficha', () => {
    const { container } = render(<CursosPage />)
    const texto = container.textContent!
    expect(texto).toContain(`hasta ${alumnosMaximosPorCurso()} alumnos`)
    expect(texto).not.toMatch(/gratis|\$|precio|pes(o|os)\b|ficha|de cada alumno|por alumno/i)
  })

  it('metadata y Open Graph', () => {
    expect(metadata.alternates?.canonical).toBe('/cursos')
    expect(metadata.openGraph).toMatchObject({ url: '/cursos', title: T.titulo, description: T.descripcion })
    expect(metadata.twitter).toMatchObject({ title: T.titulo })
  })

  it.each(['ninguna', 'docente', 'alumno', 'invitado'] as const)('sin píxel, sesión %s, aunque venga de un anuncio', (sesion) => {
    expect(pixelPermitido({ pagina: 'cursos', sesion, params: new URLSearchParams('origen=meta&utm_source=instagram') })).toBe(false)
  })

  it('ni la página ni sus componentes importan el píxel', () => {
    for (const f of ['app/(entrada)/cursos/page.tsx', 'components/cursos/pagina-cursos.tsx', 'components/cursos/empezar-cursos.tsx']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/pixel-de-meta|aviso-de-cookies|META_PIXEL/)
    }
  })
})

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const { params } = vi.hoisted(() => ({ params: { valor: new URLSearchParams() } }))
vi.mock('next/navigation', () => ({
  useSearchParams: () => params.valor,
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/profes/hay-video', () => ({ hayVideo: () => false }))

import ProfesPorAngulo, { dynamic, dynamicParams, generateMetadata, generateStaticParams } from './page'
import ProfesPage from '../page'
import { PROFES as T } from '@/lib/textos'

beforeEach(() => {
  params.valor = new URLSearchParams()
})
afterEach(() => cleanup())

const montar = async (angulo: string) => render(await ProfesPorAngulo({ params: Promise.resolve({ angulo }) }))

describe('/profes por ángulo (BU2)', () => {
  it('sigue estática: tres variantes armadas en el build y nada más', () => {
    expect(dynamic).toBe('force-static')
    expect(dynamicParams).toBe(false)
    expect(generateStaticParams()).toEqual([{ angulo: 'a1' }, { angulo: 'a2' }, { angulo: 'a3' }])
  })

  it.each([
    ['a1', 'Llegá a clase sabiendo qué le falta.'],
    ['a2', 'Nada le llega a tu alumno sin tu OK.'],
    ['a3', 'Cada lunes, quién practicó y quién no.'],
  ])('%s: el título del kit en el h1 y su bajada', async (angulo, titulo) => {
    await montar(angulo)
    expect(screen.getByRole('heading', { level: 1, name: titulo })).toBeTruthy()
    expect(screen.getByText(T.angulos[angulo as 'a1'].bajada)).toBeTruthy()
  })

  it('lo demás es igual a /profes: tres puntos, el botón con origen y ref, el ancla de precios, un solo h1', async () => {
    params.valor = new URLSearchParams('origen=meta&ref=AD-prueba&utm_content=a2-revisas-feed45')
    const base = render(<ProfesPage />)
    const puntosBase = base.container.querySelectorAll('ol > li').length
    cleanup()
    const { container } = await montar('a2')
    expect(container.querySelectorAll('ol > li')).toHaveLength(puntosBase)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    const href = screen.getByRole('link', { name: 'Empezar gratis con 2 alumnos' }).getAttribute('href') ?? ''
    expect(new URL(href, 'https://x.test').searchParams.get('origen')).toBe('meta')
    expect(container.querySelector('[data-ancla]')).toBeTruthy()
    expect(container.querySelector('[data-tarjeta-ejemplo]')).toBeTruthy()
  })

  it('la captura del ángulo 2 (la revisión) va primera; en la de siempre, «Para hoy»', async () => {
    const { container } = await montar('a2')
    expect(container.querySelector('figure figcaption')?.textContent).toContain(T.pantallas.revision.titulo)
    cleanup()
    const base = render(<ProfesPage />)
    expect(base.container.querySelector('figure figcaption')?.textContent).toContain(T.pantallas.paraHoy.titulo)
  })

  it('un ángulo que no existe es 404', async () => {
    await expect(ProfesPorAngulo({ params: Promise.resolve({ angulo: 'a9' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('las variantes no se indexan, su canónica es /profes y cada pestaña lleva el título de su ángulo', async () => {
    const titulos = new Set<string>()
    for (const angulo of ['a1', 'a2', 'a3']) {
      const m = await generateMetadata({ params: Promise.resolve({ angulo }) })
      expect(m.alternates?.canonical).toBe('/profes')
      expect(m.robots).toMatchObject({ index: false })
      expect(m.title).not.toBe('Empezá gratis con 2 alumnos')
      titulos.add(String(m.title))
    }
    expect(titulos.size).toBe(3)
    expect([...titulos][1]).toBe('Nada le llega a tu alumno sin tu OK')
  })
})

describe('/profes por ángulo (L6) · los 3 pasos', () => {
  it.each(['a1', 'a2', 'a3'] as const)('%s: trae sus 3 pasos y se ven en el orden', async (angulo) => {
    const { container } = await montar(angulo)
    const items = [...container.querySelectorAll('ol > li')].map((li) => li.textContent?.replace(/^\d/, ''))
    expect(items).toEqual(T.angulos[angulo].pasos)
    expect(T.angulos[angulo].pasos).toHaveLength(3)
  })
  it('a3: el último paso ya no repite la bajada («qué tema le falta a cada uno») y habla de lo que se ve en vivo', async () => {
    expect(T.angulos.a3.pasos[2]).not.toMatch(/qué tema le falta/)
    expect(T.angulos.a3.pasos[2]).toMatch(/en vivo/)
  })
  it('los pasos de cada ángulo son distintos entre sí', () => {
    const textos = (['a1', 'a2', 'a3'] as const).map((a) => T.angulos[a].pasos.join('|'))
    expect(new Set(textos).size).toBe(3)
  })
  it('sin ángulo, /profes sigue con sus puntos de siempre', () => {
    const { container } = render(<ProfesPage />)
    expect([...container.querySelectorAll('ol > li')].map((li) => li.textContent?.replace(/^\d/, ''))).toEqual(T.puntos)
  })
  it('sigue estática', () => {
    expect(dynamic).toBe('force-static')
  })
})

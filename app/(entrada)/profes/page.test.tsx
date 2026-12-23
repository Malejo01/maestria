// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'

const { params } = vi.hoisted(() => ({ params: { valor: new URLSearchParams() } }))
vi.mock('next/navigation', () => ({ useSearchParams: () => params.valor }))
// AU1: si existe public/profes/reel.mp4 lo decide el build; acá se fija por test.
const { reel } = vi.hoisted(() => ({ reel: { existe: false } }))
vi.mock('@/components/profes/hay-video', () => ({ hayVideo: () => reel.existe }))

import ProfesPage, { metadata } from './page'

beforeEach(() => {
  params.valor = new URLSearchParams()
  // jsdom no implementa `play()` ni `load()`: con el video presente, el reel los llama y jsdom avisa «Not implemented». Nada se afirma sobre eso.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('/profes (AA3 + AB2)', () => {
  it('título, bajada y los tres puntos de la oferta v3', () => {
    render(<ProfesPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Empezá gratis con 2 alumnos.' })).toBeTruthy()
    expect(screen.getByText('Nada le llega a tu alumno sin tu OK.')).toBeTruthy()
    expect(within(screen.getByRole('list', { name: 'Empezá gratis con 2 alumnos.' })).getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByText(/Subís tu programa en PDF, Word o una foto desde tu cuenta/)).toBeTruthy()
    expect(screen.getByText(/la aprobás en un clic/)).toBeTruthy()
    expect(screen.getByText(/Cada lunes ves en MaestrIA quién practicó/)).toBeTruthy()
  })

  it('BF1 · no promete cargar el programa por videollamada, ni el mail del lunes', () => {
    const { container } = render(<ProfesPage />)
    const texto = `${container.textContent} ${metadata.description}`
    expect(texto).not.toMatch(/videollamada/i)
    expect(texto).not.toMatch(/te lo cargo/i)
    expect(texto).not.toMatch(/mail|correo/i)
  })

  it('BF1 · vista previa: Open Graph y Twitter con título y descripción, y la imagen por archivo', async () => {
    expect(metadata.openGraph?.title).toBe('Empezá gratis con 2 alumnos')
    expect(metadata.openGraph?.description).toBe(metadata.description)
    expect(metadata.twitter).toMatchObject({ card: 'summary_large_image', title: 'Empezá gratis con 2 alumnos' })
    const { existsSync } = await import('node:fs')
    for (const f of ['opengraph-image.tsx', 'twitter-image.tsx']) expect(existsSync(new URL(f, import.meta.url))).toBe(true)
  })

  it('el botón «Empezar gratis con 2 alumnos» conserva origen y ref', () => {
    params.valor = new URLSearchParams('origen=meta&ref=AD-prueba')
    render(<ProfesPage />)
    const href = screen.getByRole('link', { name: 'Empezar gratis con 2 alumnos' }).getAttribute('href') ?? ''
    const p = new URL(href, 'https://x.test')
    expect(p.pathname).toBe('/sign-in')
    expect(p.searchParams.get('rol')).toBe('docente')
    expect(p.searchParams.get('callbackUrl')).toBe('/teacher')
    expect(p.searchParams.get('origen')).toBe('meta')
    expect(p.searchParams.get('ref')).toBe('AD-PRUEBA')
  })

  it('AB2 · el copy no dice «30 días», «revisando» ni «IA que corrige todo»', () => {
    const { container } = render(<ProfesPage />)
    const texto = `${container.textContent} ${metadata.description}`
    expect(texto).not.toMatch(/30 días/i)
    expect(texto).not.toMatch(/revisando/i)
    expect(texto).not.toMatch(/ahorrá horas/i)
    expect(texto).not.toMatch(/corrige todo/i)
  })

  it('el ancla de precio, con el monto del bloque si está la variable', () => {
    vi.stubEnv('MAESTRIA_PRECIO_MENSUAL_BLOQUE', '15000')
    render(<ProfesPage />)
    expect(screen.getByText(/¿Más de 2 alumnos\? \$\s?15\.000 por mes, para 5\. Menos que una clase\./)).toBeTruthy()
  })

  it('sin la variable de precio, el ancla no muestra ningún número de pesos', () => {
    vi.stubEnv('MAESTRIA_PRECIO_MENSUAL_BLOQUE', '')
    const { container } = render(<ProfesPage />)
    const ancla = container.querySelector('[data-ancla]')?.textContent ?? ''
    expect(ancla).toBe('¿Más de 2 alumnos? Menos que una clase por mes, para 5.')
    expect(ancla).not.toMatch(/\$/)
  })

  it('BF1 · no ofrece cargar el programa por la docente: ni botón de WhatsApp ni «cargues»', () => {
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '+54 9 11 1234 5678')
    const { container } = render(<ProfesPage />)
    expect(screen.queryByRole('link', { name: /me lo cargues/ })).toBeNull()
    expect(container.querySelector('a[href*="wa.me"]')).toBeNull()
    expect(container.querySelector('[data-cargamelo]')).toBeNull()
  })

  it('sin public/profes/reel.mp4, el póster en lugar del video; y el link a precios', () => {
    const { container } = render(<ProfesPage />)
    expect(container.querySelector('video')).toBeNull()
    expect(container.querySelector('img[src*="reel-poster"][alt=""]')).not.toBeNull()
    expect(screen.getByText(/30 segundos: generar, revisar, mandar y ver en vivo/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver precios' }).getAttribute('href')).toBe('/precios?para=profes')
  })

  it('AU1 · con public/profes/reel.mp4, el video (sin cargar hasta verse)', () => {
    reel.existe = true
    try {
      const { container } = render(<ProfesPage />)
      const video = container.querySelector('video')
      expect(video).not.toBeNull()
      expect(video?.getAttribute('preload')).toBe('none')
    } finally {
      reel.existe = false
    }
  })

  it('AU1 · sin la X ni «sin verificar» en la tarjeta de ejemplo', () => {
    const { container } = render(<ProfesPage />)
    expect(container.textContent).not.toMatch(/sin verificar/i)
    expect(screen.queryByRole('button')).toBeNull()
    expect(container.querySelector('[data-tarjeta-ejemplo] svg:not([aria-hidden="true"])')).toBeNull()
  })

  it('AU1 · cada barra tiene su nivel, escrito y en el nombre accesible', () => {
    const { container } = render(<ProfesPage />)
    const niveles = [...container.querySelectorAll('[data-tarjeta-ejemplo] li')].map((li) => li.getAttribute('data-nivel'))
    expect(niveles).toEqual(['bien', 'regular', 'flojo', 'flojo'])
    const nombres = [...container.querySelectorAll('[role="meter"]')].map((m) => m.getAttribute('aria-label'))
    expect(nombres).toEqual([
      '4 de 5 (80 %), nivel Bien',
      '3 de 4 (75 %), nivel Regular',
      '2 de 4 (50 %), nivel Flojo',
      '1 de 4 (25 %), nivel Flojo',
    ])
    expect(container.textContent).toMatch(/75 % Regular/)
  })

  it('AU1 · las tres capturas, con alt que describe y tamaño fijo', () => {
    const { container } = render(<ProfesPage />)
    const imgs = [...container.querySelectorAll('img[data-captura-profes]')]
    expect(imgs).toHaveLength(3)
    for (const img of imgs) {
      expect(Number(img.getAttribute('width'))).toBeGreaterThan(0)
      expect(Number(img.getAttribute('height'))).toBeGreaterThan(0)
      expect((img.getAttribute('alt') ?? '').length).toBeGreaterThan(40)
      expect(img.getAttribute('loading')).toBe('lazy')
    }
    expect(screen.getByRole('img', { name: /pantalla Para hoy/ })).toBeTruthy()
    expect(screen.getByRole('img', { name: /revisión de preguntas/ })).toBeTruthy()
    expect(screen.getByRole('img', { name: /seguimiento en vivo/ })).toBeTruthy()
  })
})

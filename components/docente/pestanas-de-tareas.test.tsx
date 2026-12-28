// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PestanasDeTareas } from './pestanas-de-tareas'
import { avisarQueCambioLoPendiente } from '@/lib/para-corregir'
import { PANEL_DOCENTE } from '@/lib/textos'

const movimiento = vi.hoisted(() => ({ reducido: false }))
vi.mock('framer-motion', async (original) => ({ ...(await original<typeof import('framer-motion')>()), useReducedMotion: () => movimiento.reducido }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// «Sin pendientes»: la lectura contesta `{ ensayos: [] }`. LS136b: el montaje va dentro de un `act` asíncrono (`montar`), así la respuesta
// llega antes de las aserciones y el estado «cargó y no hay pendientes» sí se prueba (con la lectura colgada ese caso no se cubría).
const sinPendientes = () => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ensayos: [] }), { status: 200 })))
const montar = async (ui: React.ReactElement) => {
  await act(async () => {
    render(ui)
  })
}

describe('PestanasDeTareas (AG2)', () => {
  it('BO3 · suma a las largas las cortas que esperan revisión (no las que la IA dio por buenas ni las revisadas)', async () => {
    const cuerpo = (url: string) =>
      url.endsWith('/cortas')
        ? { cortas: [{ estado: 'ia', correcta: false }, { estado: 'sin-calificar', correcta: null }, { estado: 'ia', correcta: true }, { estado: 'revisada', correcta: false }] }
        : { ensayos: [{}] }
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(cuerpo(url)), { status: 200 })))
    render(<PestanasDeTareas activa="corregir" />)
    expect(await screen.findByRole('link', { name: 'Corregir respuestas (3)' })).toBeTruthy()
  })

  it('CE7a · el número vuelve a leerse cuando la pantalla avisa que se guardó una revisión', async () => {
    let pendientes = 2
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(url.endsWith('/cortas') ? { cortas: [] } : { ensayos: Array(pendientes).fill({}) }), { status: 200 })))
    render(<PestanasDeTareas activa="corregir" />)
    expect(await screen.findByRole('link', { name: 'Corregir respuestas (2)' })).toBeTruthy()
    pendientes = 1
    await act(async () => {
      avisarQueCambioLoPendiente()
    })
    expect(await screen.findByRole('link', { name: 'Corregir respuestas (1)' })).toBeTruthy()
  })

  it('muestra las cinco pestañas siempre, también «Corregir» sin pendientes', async () => {
    sinPendientes()
    await montar(<PestanasDeTareas activa="guardadas" />)
    const nav = screen.getByRole('navigation', { name: PANEL_DOCENTE.tareas.etiqueta })
    expect(nav.textContent).toContain('Guardadas')
    for (const nombre of ['Armar', 'Banco', 'Traer preguntas de Moodle', 'Corregir respuestas']) {
      expect(screen.getByText(nombre)).toBeTruthy()
    }
    expect(screen.getByRole('link', { name: 'Corregir respuestas' }).getAttribute('href')).toBe('/teacher/correcciones')
  })

  it('«Para corregir» lleva la cuenta cuando hay pendientes', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ensayos: [{}, {}] }), { status: 200 })))
    render(<PestanasDeTareas activa="banco" />)
    expect((await screen.findByRole('link', { name: 'Corregir respuestas (2)' })).getAttribute('href')).toBe('/teacher/correcciones')
  })

  it('marca la activa con aria-current', async () => {
    sinPendientes()
    await montar(<PestanasDeTareas activa="banco" />)
    expect(screen.getByRole('link', { name: 'Banco' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Traer preguntas de Moodle' }).getAttribute('aria-current')).toBeNull()
  })

  it('dentro de Tareas, Guardadas y Armar cambian la vista sin salir', async () => {
    sinPendientes()
    const alElegir = vi.fn()
    await montar(<PestanasDeTareas activa="guardadas" alElegir={alElegir} />)
    fireEvent.click(screen.getByRole('button', { name: 'Armar' }))
    expect(alElegir).toHaveBeenCalledWith('armar')
    expect(screen.getByRole('button', { name: 'Guardadas' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Banco' }).getAttribute('href')).toBe('/teacher/banco')
  })

  it('fuera de Tareas, Guardadas y Armar son links', async () => {
    sinPendientes()
    await montar(<PestanasDeTareas activa="importar" />)
    expect(screen.getByRole('link', { name: 'Guardadas' }).getAttribute('href')).toBe('/teacher?seccion=tareas')
    expect(screen.getByRole('link', { name: 'Armar' }).getAttribute('href')).toBe('/teacher?seccion=tareas&armar=1')
  })
})

// C441 · jsdom no mide: las posiciones se simulan. La tira va de 0 a 390; la pestaña activa queda en `left`..`left + 120`.
describe('PestanasDeTareas · la pestaña activa se ve (C441)', () => {
  const llamadas: { el: Element; opciones: unknown }[] = []
  const paginaMovida = vi.fn()
  const caja = (left: number, right: number, top: number) => ({ left, right, top, bottom: top + 44, width: right - left, height: 44, x: left, y: top, toJSON: () => ({}) }) as DOMRect
  const posiciones = (left: number, top = 100) =>
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.hasAttribute('data-desplazable')) return caja(0, 390, top)
      return this.getAttribute('aria-current') === 'page' ? caja(left, left + 120, top) : caja(0, 0, top)
    })

  beforeEach(() => {
    llamadas.length = 0
    paginaMovida.mockClear()
    movimiento.reducido = false
    Element.prototype.scrollTo = function (this: Element, opciones?: unknown) {
      llamadas.push({ el: this, opciones })
    } as typeof Element.prototype.scrollTo
    Element.prototype.scrollIntoView = paginaMovida
    sinPendientes()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    delete (Element.prototype as { scrollTo?: unknown }).scrollTo
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
  })

  it('fuera de la vista por la derecha, corre la tira hasta verla, sin la flecha encima', async () => {
    posiciones(300)
    await montar(<PestanasDeTareas activa="corregir" />)
    expect(llamadas[0].el.hasAttribute('data-desplazable')).toBe(true)
    // 420 (borde derecho de la activa) - (390 - 32 de la flecha).
    expect(llamadas[0].opciones).toEqual({ left: 62, behavior: 'smooth' })
  })

  it('fuera de la vista por la izquierda, vuelve hacia atrás', async () => {
    posiciones(-50)
    await montar(<PestanasDeTareas activa="corregir" />)
    expect(llamadas[0].opciones).toEqual({ left: -50, behavior: 'smooth' })
  })

  it('con movimiento reducido no hay smooth', async () => {
    movimiento.reducido = true
    posiciones(500)
    await montar(<PestanasDeTareas activa="corregir" />)
    expect(llamadas.length).toBeGreaterThan(0)
    for (const l of llamadas) expect((l.opciones as ScrollToOptions).behavior).toBe('auto')
  })

  it('a la vista, no se mueve nada', async () => {
    posiciones(20)
    await montar(<PestanasDeTareas activa="corregir" />)
    expect(llamadas).toHaveLength(0)
  })

  it('vuelve a mirar cuando cambia la cuenta', async () => {
    let pendientes = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(url.endsWith('/cortas') ? { cortas: [] } : { ensayos: Array(pendientes).fill({}) }), { status: 200 })))
    posiciones(300)
    await montar(<PestanasDeTareas activa="corregir" />)
    const antes = llamadas.length
    pendientes = 2
    await act(async () => {
      avisarQueCambioLoPendiente()
    })
    await screen.findByRole('link', { name: 'Corregir respuestas (2)' })
    expect(llamadas.length).toBe(antes + 1)
  })

  it('nunca mueve la página, ni con las pestañas fuera de la pantalla', async () => {
    posiciones(500, -20)
    await montar(<PestanasDeTareas activa="corregir" />)
    expect(llamadas.length).toBeGreaterThan(0)
    expect(paginaMovida).not.toHaveBeenCalled()
  })
})

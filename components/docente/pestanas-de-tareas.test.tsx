// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PestanasDeTareas } from './pestanas-de-tareas'
import { avisarQueCambioLoPendiente } from '@/lib/para-corregir'
import { PANEL_DOCENTE } from '@/lib/textos'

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
    for (const nombre of ['Armar', 'Banco', 'Importar preguntas (Moodle)', 'Corregir respuestas']) {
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
    expect(screen.getByRole('link', { name: 'Importar preguntas (Moodle)' }).getAttribute('aria-current')).toBeNull()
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

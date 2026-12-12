// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ComoHago } from './como-hago'
import { almacenDeSesion, leerRecorrido } from '@/lib/recorrido'
import { EVENTO_ABRIR_REPORTE } from '@/lib/algo-no-anduvo'
import { COMO_HAGO as T } from '@/lib/textos'

const empujar = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: empujar }) }))

function red(estado: number, cuerpo: unknown) {
  const f = vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: estado }))
  vi.stubGlobal('fetch', f)
  return f
}
async function preguntar(texto = 'cómo mando una tarea a un grupo') {
  render(<ComoHago />)
  fireEvent.change(screen.getByLabelText(T.etiqueta), { target: { value: texto } })
  // LS136b: el clic dentro de un act asíncrono, para que la respuesta (o el error) que llega enseguida no caiga fuera de act.
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: T.preguntar }))
  })
}

beforeEach(() => {
  window.sessionStorage.clear()
  empujar.mockClear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ComoHago (AN5)', () => {
  it('muestra la respuesta y «Mostrame dónde» inicia el recorrido y navega', async () => {
    const f = red(200, { respuesta: 'Tocá este botón.', accion: 'mandar-tarea', articulo: null, sabe: true })
    await preguntar()
    expect(await screen.findByText('Tocá este botón.')).toBeTruthy()
    expect(JSON.parse(String((f.mock.calls[0] as unknown[])[1] && ((f.mock.calls[0] as unknown[])[1] as RequestInit).body))).toEqual({ pregunta: 'cómo mando una tarea a un grupo' })
    fireEvent.click(screen.getByRole('button', { name: T.mostrarDonde }))
    expect(empujar).toHaveBeenCalledWith('/teacher?seccion=tareas')
    expect(leerRecorrido(almacenDeSesion())?.pasos[0]).toMatchObject({ ruta: '/teacher?seccion=tareas', objetivo: 'asignar' })
  })

  it('una acción que no está en el índice no muestra «Mostrame dónde»', async () => {
    red(200, { respuesta: 'Andá a /admin', accion: 'ir-al-admin', articulo: null, sabe: true })
    await preguntar()
    expect(await screen.findByText(T.noSe)).toBeTruthy()
    expect(screen.queryByRole('button', { name: T.mostrarDonde })).toBeNull()
  })

  it('si no sabe: ofrece «Algo no anduvo» y el botón abre el formulario', async () => {
    red(200, { respuesta: 'No sé', accion: null, articulo: null, sabe: false })
    const abrir = vi.fn()
    window.addEventListener(EVENTO_ABRIR_REPORTE, abrir)
    await preguntar()
    fireEvent.click(await screen.findByRole('button', { name: T.contarloEnReporte }))
    await waitFor(() => expect(abrir).toHaveBeenCalled())
    window.removeEventListener(EVENTO_ABRIR_REPORTE, abrir)
  })

  it('el tope diario muestra el texto del servidor y «Algo no anduvo»', async () => {
    red(429, { error: T.tope })
    await preguntar()
    expect(await screen.findByText(T.tope)).toBeTruthy()
    expect(screen.getByRole('button', { name: T.contarloEnReporte })).toBeTruthy()
  })

  it('un error de red muestra el texto amable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('Failed to fetch') }))
    await preguntar()
    expect(await screen.findByText(T.error)).toBeTruthy()
  })

  it('un artículo se ofrece como link a la guía', async () => {
    red(200, { respuesta: 'Leé la guía.', accion: null, articulo: { slug: 'armar-una-tarea', titulo: 'Armar una tarea' }, sabe: true })
    await preguntar()
    const link = await screen.findByRole('link', { name: /Armar una tarea/ })
    expect(link.getAttribute('href')).toBe('/ayuda/armar-una-tarea')
  })

  it('pregunta vacía: avisa y no llama a la red', () => {
    const f = red(200, {})
    render(<ComoHago />)
    fireEvent.click(screen.getByRole('button', { name: T.preguntar }))
    expect(screen.getByRole('alert').textContent).toBe(T.preguntaVacia)
    expect(f).not.toHaveBeenCalled()
  })
})

describe('ComoHago · pantalla chica (AN5b)', () => {
  it('el campo ocupa todo el ancho en el celular, es alto y no usa opacidad', () => {
    render(<ComoHago />)
    const campo = screen.getByLabelText(T.etiqueta)
    expect(campo.className).toContain('w-full')
    expect(campo.className).toContain('sm:flex-1')
    expect(campo.className).toContain('h-12')
    expect(campo.className).not.toContain('opacity')
    expect(campo.className).not.toMatch(/(^|\s)flex-1/)
  })
  it('«Mostrame dónde» con acción con previa guarda el aviso en el recorrido', async () => {
    red(200, { respuesta: 'Tocá «Mandar a mi grupo».', accion: 'mandar-tarea', articulo: null, sabe: true })
    await preguntar()
    fireEvent.click(await screen.findByRole('button', { name: T.mostrarDonde }))
    expect(leerRecorrido(almacenDeSesion())?.pasos[0].sinObjetivo?.texto).toMatch(/primero armá una/)
  })
})

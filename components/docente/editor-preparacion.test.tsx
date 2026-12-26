// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { EditorPreparacion } from './editor-preparacion'
import { PREPARACION_VACIA } from '@/lib/preparacion'
import { FICHA_PREPARACION } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('AQ4 · EditorPreparacion', () => {
  it('llegando con ?preparar=1 el foco va al selector «Qué prepara»', () => {
    window.history.replaceState(null, '', '/teacher/alumnos/x?preparar=1')
    render(<EditorPreparacion url="/api/x" inicial={null} enfocarAlAbrir />)
    expect(document.activeElement).toBe(screen.getByRole('combobox'))
  })

  it('sin el parámetro, o sin pedirlo, no roba el foco', () => {
    render(<EditorPreparacion url="/api/x" inicial={null} enfocarAlAbrir />)
    expect(document.activeElement).toBe(document.body)
    cleanup()
    window.history.replaceState(null, '', '/?preparar=1')
    render(<EditorPreparacion url="/api/x" inicial={null} />)
    expect(document.activeElement).toBe(document.body)
  })

  it('una fecha pasada se avisa en un recuadro visible (role=status), sin bloquear', () => {
    render(<EditorPreparacion url="/api/x" inicial={{ ...PREPARACION_VACIA, tipo: 'parcial_final', fecha: '2020-01-10' }} />)
    const aviso = screen.getByText(FICHA_PREPARACION.avisos.fechaPasada)
    // LS124a · El rol lo lleva la región que lo contiene (siempre montada), no el recuadro.
    expect(aviso.parentElement?.getAttribute('role')).toBe('status')
    expect(aviso.className).toContain('border-flojo')
  })

  it('LS124a · el aviso de la fecha pasada entra a una región viva que ya estaba montada', () => {
    const { container } = render(<EditorPreparacion url="/api/x" inicial={{ ...PREPARACION_VACIA, tipo: 'parcial_final', fecha: '2999-01-10' }} />)
    const region = container.querySelector('[data-aviso-fecha-pasada]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    // Vacía sale del flujo y no es el último hijo en un `space-y`: acá el bloque no lo es, pero no debe sumar lugar.
    expect(region.className).toContain('empty:sr-only')
    fireEvent.change(container.querySelector('input[type="date"]') as HTMLInputElement, { target: { value: '2020-01-10' } })
    expect(region.textContent).toBe(FICHA_PREPARACION.avisos.fechaPasada)
    expect(container.querySelector('[data-aviso-fecha-pasada]')).toBe(region)
  })
})

describe('EQC8.1 · la fecha borrada', () => {
  const guardarYLeer = async (fetch: ReturnType<typeof vi.fn>) => {
    fireEvent.click(screen.getByRole('button', { name: FICHA_PREPARACION.guardarEste }))
    await waitFor(() => expect(screen.getByText(FICHA_PREPARACION.guardado)).toBeTruthy())
    return JSON.parse(fetch.mock.calls.at(-1)![1].body as string)
  }
  const conFetch = () => {
    const fetch = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    return fetch
  }
  const fecha = (c: HTMLElement) => c.querySelector('input[type="date"]') as HTMLInputElement

  it('borrar la fecha que venía de la ficha deja guardar, lo dice en el pedido y avisa', async () => {
    const fetch = conFetch()
    const alBorrarFecha = vi.fn()
    const { container } = render(<EditorPreparacion url="/api/x" inicial={null} fechaDeRespaldo="2999-01-10" alBorrarFecha={alBorrarFecha} />)
    fireEvent.change(fecha(container), { target: { value: '' } })
    const cuerpo = await guardarYLeer(fetch)
    expect(cuerpo).toMatchObject({ borrarFecha: true, preparacion: { fecha: null } })
    expect(alBorrarFecha).toHaveBeenCalledTimes(1)
  })

  it('guardar otra cosa sin haber tenido fecha no dice que la borró', async () => {
    const fetch = conFetch()
    const alBorrarFecha = vi.fn()
    render(<EditorPreparacion url="/api/x" inicial={null} alBorrarFecha={alBorrarFecha} />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'mesa' } })
    expect(await guardarYLeer(fetch)).not.toHaveProperty('borrarFecha')
    expect(alBorrarFecha).not.toHaveBeenCalled()
  })

  it('una fecha puesta y guardada, y después borrada, también lo dice', async () => {
    const fetch = conFetch()
    const { container } = render(<EditorPreparacion url="/api/x" inicial={null} />)
    fireEvent.change(fecha(container), { target: { value: '2999-01-10' } })
    expect(await guardarYLeer(fetch)).not.toHaveProperty('borrarFecha')
    fireEvent.change(fecha(container), { target: { value: '' } })
    expect(await guardarYLeer(fetch)).toMatchObject({ borrarFecha: true })
  })
})

describe('EQC8.1 · el respaldo que se borró en otro grupo', () => {
  const fecha = (c: HTMLElement) => c.querySelector('input[type="date"]') as HTMLInputElement

  it('se vacía sin perder lo escrito, y guardar no la escribe ni dice que la borró', async () => {
    const fetch = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    const { container, rerender } = render(<EditorPreparacion url="/api/x" inicial={null} fechaDeRespaldo="2999-01-10" />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'mesa' } })
    rerender(<EditorPreparacion url="/api/x" inicial={null} fechaDeRespaldo={null} />)
    expect(fecha(container).value).toBe('')
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('mesa')
    fireEvent.click(screen.getByRole('button', { name: FICHA_PREPARACION.guardarEste }))
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    const cuerpo = JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(cuerpo.preparacion.fecha).toBeNull()
    expect(cuerpo).not.toHaveProperty('borrarFecha')
  })

  it('una fecha que la docente cambió no se toca', () => {
    const { container, rerender } = render(<EditorPreparacion url="/api/x" inicial={null} fechaDeRespaldo="2999-01-10" />)
    fireEvent.change(fecha(container), { target: { value: '2999-02-20' } })
    rerender(<EditorPreparacion url="/api/x" inicial={null} fechaDeRespaldo={null} />)
    expect(fecha(container).value).toBe('2999-02-20')
  })

  it('si la ficha no se tocó (es de otra materia), no avisa que quedó sin fecha', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"fichaSinFecha":false}', { status: 200 })))
    const alBorrarFecha = vi.fn()
    const { container } = render(<EditorPreparacion url="/api/x" inicial={null} fechaDeRespaldo="2999-01-10" alBorrarFecha={alBorrarFecha} />)
    fireEvent.change(fecha(container), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: FICHA_PREPARACION.guardarEste }))
    await waitFor(() => expect(screen.getByText(FICHA_PREPARACION.guardado)).toBeTruthy())
    expect(alBorrarFecha).not.toHaveBeenCalled()
  })
})

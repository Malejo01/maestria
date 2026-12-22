// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Correcciones } from './correcciones'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const ensayo = (id: number, sugerencia: EnsayoParaCorregir['sugerencia'] = null): EnsayoParaCorregir =>
  ({
    respuestaId: id,
    alumno: 'Alumna',
    grupo: 'Grupo',
    tarea: 'Tarea',
    consigna: 'Explicá',
    respuesta: 'Texto',
    guia: null,
    rubrica: [{ criterio: 'Claridad' }, { criterio: 'Ejemplos' }],
    sugerencia,
  }) as unknown as EnsayoParaCorregir

const sug = { criterios: [{ criterio: 'Claridad', nivel: 'logrado', devolucion: 'bien' }, { criterio: 'Ejemplos', nivel: 'parcial', devolucion: '' }], nota: 8, devolucion: 'Buen trabajo' }
const res = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
const AVISO = /Sugerencia de MaestrIA/

describe('BM2a · «Corregir respuestas»', () => {
  it('sin sugerencia no aparece «Sugerencia de MaestrIA»', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    expect(screen.queryByText(AVISO)).toBeNull()
  })

  it('una «sugerencia» vacía o incompleta tampoco cuenta como sugerida', () => {
    render(<Correcciones inicial={[ensayo(1, { criterios: [], nota: 0, devolucion: '' })]} />)
    expect(screen.queryByText(AVISO)).toBeNull()
  })

  it('con una sugerencia guardada, el aviso sí está', () => {
    render(<Correcciones inicial={[ensayo(1, sug as never)]} />)
    expect(screen.getByText(AVISO)).toBeTruthy()
  })

  it('«Sugerir nota» no corre sola; al apretarlo, recién después aparece el aviso', async () => {
    const fetchMock = vi.fn(async () => res({ sugerencia: sug }))
    vi.stubGlobal('fetch', fetchMock)
    render(<Correcciones inicial={[ensayo(1)]} />)
    expect(fetchMock).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Sugerir nota' }))
    expect(await screen.findByText(AVISO)).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('al confirmar, queda un mensaje de listo en una región role=status que ya estaba montada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ ok: true })))
    const { container } = render(<Correcciones inicial={[ensayo(1, sug as never), ensayo(2)]} />)
    const region = container.querySelector('[role="status"]')
    expect(region).toBeTruthy()
    expect(region?.textContent).toBe('')
    fireEvent.click(screen.getAllByRole('button', { name: 'Confirmar y mostrar al alumno' })[0])
    await waitFor(() => expect(container.querySelector('[role="status"]')?.textContent).toBe('Listo: el alumno ya la ve.'))
    expect(container.querySelector('[role="status"]')).toBe(region)
  })

  it('confirmando la última, el mensaje de listo queda junto al estado vacío', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ ok: true })))
    render(<Correcciones inicial={[ensayo(1, sug as never)]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y mostrar al alumno' }))
    expect((await screen.findByRole('status')).textContent).toBe('Listo: el alumno ya la ve.')
  })

  it('EQB2.3 · con la nota del intento, el aviso la dice con coma y nombra al alumno', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ ok: true, nota: 8.6 })))
    const { container } = render(<Correcciones inicial={[ensayo(1, sug as never), ensayo(2)]} />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Confirmar y mostrar al alumno' })[0])
    await waitFor(() => expect(container.querySelector('[data-aviso-de-correccion]')?.textContent).toBe('Listo: la tarea de Alumna quedó en 8,6 sobre 10. Ya la ve.'))
  })
})

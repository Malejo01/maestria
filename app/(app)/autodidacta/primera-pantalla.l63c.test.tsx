// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

/** L63-3 (§33) · Sin materias: un solo botón principal, el del próximo paso. Con materias, el formulario queda como estaba. */
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => null }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('@/components/autodidacta/archivo-del-programa', async (original) => {
  const real = await original<typeof import('@/components/autodidacta/archivo-del-programa')>()
  return {
    ArchivoDelPrograma: (props: Parameters<typeof real.ArchivoDelPrograma>[0]) => (
      <>
        <real.ArchivoDelPrograma {...props} />
        <button type="button" onClick={() => props.onElegido(new File(['x'], 'historia.pdf', { type: 'application/pdf' }))}>
          elegir de prueba
        </button>
      </>
    ),
  }
})

import { AutodidactaCliente } from './autodidacta-cliente'
import { AUTODIDACTA as T } from '@/lib/textos'

let materias: unknown[]
beforeEach(() => {
  materias = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () =>
        String(url).includes('parse-program')
          ? { units: [{ name: 'Unidad 1', topics: [{ name: 'Roma' }] }] }
          : { disponible: true, materias, archivadas: [] },
    })),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** Los que se dibujan como principal (el color de la acción), sea botón o la etiqueta del archivo. */
const principales = () => [...document.querySelectorAll('button, label, a')].filter((e) => e.classList.contains('bg-accion')).map((e) => e.textContent)

describe('L63-3 · la primera pantalla sin materias', () => {
  it('el título es «Contanos qué rendís» y el único principal es «Elegir el programa»', async () => {
    render(<AutodidactaCliente />)
    expect(await screen.findByRole('heading', { name: 'Contanos qué rendís' })).toBeTruthy()
    expect(principales()).toEqual([T.elegirPrograma])
  })

  it('leído el programa, el principal pasa a «Crear mi materia»', async () => {
    render(<AutodidactaCliente />)
    fireEvent.click(await screen.findByRole('button', { name: 'elegir de prueba' }))
    await screen.findByText(T.temasLeidos(1, 1))
    expect(principales()).toEqual([T.crear])
  })

  it('al escribir los temas, el principal es «Usar estos temas»', async () => {
    render(<AutodidactaCliente />)
    fireEvent.click(await screen.findByRole('button', { name: T.escribirTemas.boton }))
    expect(principales()).toEqual([T.escribirTemas.usar])
  })

  it('con materias queda igual: «Crear mi materia» principal y el archivo secundario', async () => {
    materias = [{ id: 1, nombre: 'Historia', fechaExamen: null, temas: 3 }]
    render(<AutodidactaCliente />)
    fireEvent.click(await screen.findByRole('button', { name: T.lista.agregarOtra }))
    expect(principales().filter((t) => t === T.crear || t === T.elegirPrograma)).toEqual([T.crear])
  })
})

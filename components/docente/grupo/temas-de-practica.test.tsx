// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TemasDePractica } from './temas-de-practica'
import { PRACTICA_TEMAS } from '@/lib/textos'

/** AK1 · El selector de temas del grupo y su válvula (sin la 056 no se dibuja). Fetch simulado. */
const T = PRACTICA_TEMAS.docente

const unidades = [
  { id: 'u1', name: 'Números', topics: [{ id: 't1', name: 'Suma' }, { id: 't2', name: 'Resta' }] },
  { id: 'u2', name: 'Geometría', topics: [{ id: 't3', name: 'Áreas' }] },
]

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function simular(get: unknown, patch?: { status: number; cuerpo: unknown }) {
  const llamadas: { url: string; metodo: string; cuerpo?: string }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.push({ url: String(url), metodo: init?.method ?? 'GET', cuerpo: init?.body as string | undefined })
      if (init?.method === 'PATCH') return new Response(JSON.stringify(patch?.cuerpo ?? {}), { status: patch?.status ?? 200 })
      return new Response(JSON.stringify(get), { status: 200 })
    }),
  )
  return llamadas
}

describe('TemasDePractica (AK1)', () => {
  it('sin la 056 (disponible:false) no dibuja nada', async () => {
    const llamadas = simular({ disponible: false, unidades: [], abiertos: null })
    const { container } = render(<TemasDePractica grupoId={4} />)
    await waitFor(() => expect(llamadas.length).toBe(1))
    expect(container.innerHTML).toBe('')
  })

  it('sin temario tampoco', async () => {
    const llamadas = simular({ disponible: true, unidades: [], abiertos: null })
    const { container } = render(<TemasDePractica grupoId={4} />)
    await waitFor(() => expect(llamadas.length).toBe(1))
    expect(container.innerHTML).toBe('')
  })

  it('si la lectura falla no dibuja nada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'x' }), { status: 500 })))
    const { container } = render(<TemasDePractica grupoId={4} />)
    await new Promise((r) => setTimeout(r, 20))
    expect(container.innerHTML).toBe('')
  })

  it('con todo el temario: lo dice y ofrece «Elegir temas» (1 clic)', async () => {
    simular({ disponible: true, unidades, abiertos: null })
    render(<TemasDePractica grupoId={4} />)
    expect(await screen.findByText(T.titulo)).toBeTruthy()
    expect(screen.getByTestId('temas-de-practica-resumen').textContent).toBe(T.todos(3))
    fireEvent.click(screen.getByRole('button', { name: T.elegir }))
    expect(screen.getByRole('checkbox', { name: 'Suma' })).toBeTruthy()
    expect((screen.getByRole('checkbox', { name: 'Suma' }) as HTMLInputElement).checked).toBe(true)
  })

  it('elegir algunos temas guarda sólo esos ids y actualiza el resumen', async () => {
    const llamadas = simular({ disponible: true, unidades, abiertos: null }, { status: 200, cuerpo: { abiertos: ['t1', 't3'] } })
    render(<TemasDePractica grupoId={4} />)
    fireEvent.click(await screen.findByRole('button', { name: T.elegir }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Resta' }))
    fireEvent.click(screen.getByRole('button', { name: T.guardar }))
    await waitFor(() => expect(screen.getByTestId('temas-de-practica-resumen').textContent).toBe(T.algunos(2, 3)))
    const patch = llamadas.find((l) => l.metodo === 'PATCH')!
    expect(patch.url).toBe('/api/teacher/classrooms/4/practica-temas')
    expect(JSON.parse(patch.cuerpo!)).toEqual({ temas: ['t1', 't3'] })
    expect(screen.getByRole('status').textContent).toBe(T.guardado)
  })

  it('la casilla de la unidad marca y desmarca todos sus temas', async () => {
    simular({ disponible: true, unidades, abiertos: ['t3'] })
    render(<TemasDePractica grupoId={4} />)
    fireEvent.click(await screen.findByRole('button', { name: T.elegirOtros }))
    fireEvent.click(screen.getByRole('checkbox', { name: T.marcarUnidad('Números') }))
    expect((screen.getByRole('checkbox', { name: 'Suma' }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('checkbox', { name: 'Resta' }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: T.marcarUnidad('Números') }))
    expect((screen.getByRole('checkbox', { name: 'Suma' }) as HTMLInputElement).checked).toBe(false)
  })

  it('sin ningún tema marcado no manda nada y lo explica', async () => {
    const llamadas = simular({ disponible: true, unidades, abiertos: ['t3'] })
    render(<TemasDePractica grupoId={4} />)
    fireEvent.click(await screen.findByRole('button', { name: T.elegirOtros }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Áreas' }))
    fireEvent.click(screen.getByRole('button', { name: T.guardar }))
    expect((await screen.findByRole('alert')).textContent).toBe(T.sinElegir)
    expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(false)
  })

  it('«Todo el temario» manda null', async () => {
    const llamadas = simular({ disponible: true, unidades, abiertos: ['t1'] }, { status: 200, cuerpo: { abiertos: null } })
    render(<TemasDePractica grupoId={4} />)
    fireEvent.click(await screen.findByRole('button', { name: T.elegirOtros }))
    fireEvent.click(screen.getByRole('button', { name: T.todoElTemario }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(T.guardadoTodo))
    expect(JSON.parse(llamadas.find((l) => l.metodo === 'PATCH')!.cuerpo!)).toEqual({ temas: null })
  })

  it('si guardar falla, lo dice y deja la edición abierta', async () => {
    simular({ disponible: true, unidades, abiertos: null }, { status: 500, cuerpo: { error: 'x' } })
    render(<TemasDePractica grupoId={4} />)
    fireEvent.click(await screen.findByRole('button', { name: T.elegir }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Suma' }))
    fireEvent.click(screen.getByRole('button', { name: T.guardar }))
    expect((await screen.findByRole('alert')).textContent).toBe(T.errorAlGuardar)
    expect(screen.getByRole('checkbox', { name: 'Suma' })).toBeTruthy()
  })
})

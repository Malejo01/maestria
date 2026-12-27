// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TemasDePractica } from './temas-de-practica'
import { PRACTICA_TEMAS } from '@/lib/textos'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { dejarPasar } from '@/tests/lib/turnos'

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
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    // Se vacían las promesas pendientes: se afirma que NO se dibuja nada y no hay evento que esperar (la lectura ya terminó o está por terminar).
    await act(async () => {
      await vaciarPromesas()
    }) // LS136b: dentro de act, la lectura simulada contesta mientras se espera
    expect(container.innerHTML).toBe('')
  })

  it('con todo el temario: lo dice, la lista está a la vista y cada tema trae sus ejercicios de la semana', async () => {
    simular({ disponible: true, unidades, abiertos: null, ejercicios: { t1: 12, t2: 1 } })
    render(<TemasDePractica grupoId={4} />)
    expect(await screen.findByText(T.titulo)).toBeTruthy()
    expect(screen.getByTestId('temas-de-practica-resumen').textContent).toBe(T.todos(3))
    expect((screen.getByRole('checkbox', { name: /^Suma/ }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText('12 ejercicios esta semana')).toBeTruthy()
    expect(screen.getByText('1 ejercicio esta semana')).toBeTruthy()
    // AR0: sin ejercicios no hay contador.
    expect(screen.queryByText('Sin ejercicios esta semana')).toBeNull()
    // Con todo abierto no hay nada que restablecer.
    expect(screen.queryByRole('button', { name: T.todoElTemario })).toBeNull()
  })

  it('AQ2 · desmarcar un tema guarda en el acto, sin botón «Guardar», y actualiza el resumen', async () => {
    const llamadas = simular({ disponible: true, unidades, abiertos: null }, { status: 200, cuerpo: { abiertos: ['t1', 't3'] } })
    render(<TemasDePractica grupoId={4} />)
    fireEvent.click(await screen.findByRole('checkbox', { name: /^Resta/ }))
    await waitFor(() => expect(screen.getByTestId('temas-de-practica-resumen').textContent).toBe(T.algunos(2, 3)))
    const patch = llamadas.find((l) => l.metodo === 'PATCH')!
    expect(patch.url).toBe('/api/teacher/classrooms/4/practica-temas')
    expect(JSON.parse(patch.cuerpo!)).toEqual({ temas: ['t1', 't3'] })
    expect(screen.getByRole('status').textContent).toBe(T.guardado)
    expect(screen.queryByRole('button', { name: /guardar/i })).toBeNull()
  })

  it('la casilla de la unidad marca y desmarca todos sus temas', async () => {
    const llamadas = simular({ disponible: true, unidades, abiertos: ['t3'] }, { status: 200, cuerpo: { abiertos: ['t1', 't2', 't3'] } })
    render(<TemasDePractica grupoId={4} />)
    fireEvent.click(await screen.findByRole('checkbox', { name: T.marcarUnidad('Números') }))
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(true))
    expect(JSON.parse(llamadas.find((l) => l.metodo === 'PATCH')!.cuerpo!)).toEqual({ temas: ['t1', 't2', 't3'] })
  })

  it('sin ningún tema marcado no manda nada y lo explica', async () => {
    const llamadas = simular({ disponible: true, unidades, abiertos: ['t3'] })
    render(<TemasDePractica grupoId={4} />)
    fireEvent.click(await screen.findByRole('checkbox', { name: /^Áreas/ }))
    expect((await screen.findByRole('alert')).textContent).toBe(T.sinElegir)
    expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(false)
    expect((screen.getByRole('checkbox', { name: /^Áreas/ }) as HTMLInputElement).checked).toBe(true)
  })

  it('«Todo el temario» manda null', async () => {
    const llamadas = simular({ disponible: true, unidades, abiertos: ['t1'] }, { status: 200, cuerpo: { abiertos: null } })
    render(<TemasDePractica grupoId={4} />)
    fireEvent.click(await screen.findByRole('button', { name: T.todoElTemario }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(T.guardadoTodo))
    expect(JSON.parse(llamadas.find((l) => l.metodo === 'PATCH')!.cuerpo!)).toEqual({ temas: null })
  })

  it('si guardar falla, lo dice y la casilla vuelve a como estaba', async () => {
    simular({ disponible: true, unidades, abiertos: null }, { status: 500, cuerpo: { error: 'x' } })
    render(<TemasDePractica grupoId={4} />)
    fireEvent.click(await screen.findByRole('checkbox', { name: /^Suma/ }))
    expect((await screen.findByRole('alert')).textContent).toBe(T.errorAlGuardar)
    await waitFor(() => expect((screen.getByRole('checkbox', { name: /^Suma/ }) as HTMLInputElement).checked).toBe(true))
  })

  it('si el guardado falla, relee lo que tiene el servidor (no vuelve a un estado optimista)', async () => {
    const llamadas = simular({ disponible: true, unidades, abiertos: ['t1', 't2'] }, { status: 500, cuerpo: { error: 'x' } })
    render(<TemasDePractica grupoId={4} />)
    fireEvent.click(await screen.findByRole('checkbox', { name: /^Suma/ }))
    await screen.findByRole('alert')
    expect(llamadas.filter((l) => l.metodo === 'GET').length).toBe(2)
  })

  it('los guardados van de a uno, en orden', async () => {
    let enCurso = 0
    let maximo = 0
    const cuerpos: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method !== 'PATCH') return new Response(JSON.stringify({ disponible: true, unidades, abiertos: null }), { status: 200 })
        enCurso++
        maximo = Math.max(maximo, enCurso)
        cuerpos.push(String(init.body))
        // Latencia simulada del servidor, no una espera del test: mantiene el primer PATCH en vuelo para que el segundo intente solaparse.
        await new Promise((r) => setTimeout(r, 15))
        enCurso--
        return new Response(JSON.stringify({ abiertos: null }), { status: 200 })
      }),
    )
    render(<TemasDePractica grupoId={4} />)
    fireEvent.click(await screen.findByRole('checkbox', { name: /^Suma/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /^Resta/ }))
    await waitFor(() => expect(cuerpos.length).toBe(2))
    // LS114d · Espera de tiempo real a propósito: el tiempo es parte de lo que se prueba. El primer PATCH tarda 15 ms simulados; hay que dejar pasar
    // más que eso para que un segundo PATCH, si se solapara, ya hubiera subido `maximo` a 2. No hay evento que esperar para una ausencia.
    await dejarPasar(40)
    expect(maximo).toBe(1)
    expect(JSON.parse(cuerpos[1]).temas).toEqual(['t3'])
  })
})

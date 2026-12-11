// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { olvidarLecturas } from '@/lib/pedir-json'

// LS131c · React 19 ya no avisa por un `setState` de un componente desmontado, así que «no hay aviso» no prueba nada.
// La señal que sí muerde: cuántas veces se llamó a un setter de estado DESPUÉS de desmontar. Se mide envolviendo `useState`.
const estado = vi.hoisted(() => ({ desmontado: false, llamadasTrasDesmontar: 0 }))
vi.mock('react', async (importOriginal) => {
  const real = await importOriginal<typeof import('react')>()
  return {
    ...real,
    useState: (inicial?: unknown) => {
      const [valor, poner] = real.useState(inicial)
      const contado = (v: unknown) => {
        if (estado.desmontado) estado.llamadasTrasDesmontar++
        return (poner as (x: unknown) => void)(v)
      }
      return [valor, contado]
    },
  }
})
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }))

import { CurriculumSelector } from './curriculum-selector'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  olvidarLecturas()
  estado.desmontado = false
  estado.llamadasTrasDesmontar = 0
})

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

describe('LS131c · CurriculumSelector: la respuesta que llega con el selector desmontado', () => {
  it.each([
    ['con datos', () => json({ grades: ['Viejo'] })],
    ['con error', () => json({ error: 'Se cayó' }, 500)],
  ])('%s: no toca ningún estado y no deja nada en pantalla', async (_nombre, respuesta) => {
    let soltar: (r: Response) => void = () => {}
    const espera = new Promise<Response>((r) => (soltar = r))
    const llamadas: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => { llamadas.push(url); return espera }))
    const { unmount } = render(<CurriculumSelector onStartQuiz={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Secundario/ }))
    await waitFor(() => expect(llamadas).toHaveLength(1))
    unmount()
    estado.desmontado = true
    await act(async () => {
      soltar(respuesta())
      await new Promise<void>((r) => setTimeout(r, 0))
    })
    expect(estado.llamadasTrasDesmontar).toBe(0)
    expect(document.body.textContent).toBe('')
  })
})

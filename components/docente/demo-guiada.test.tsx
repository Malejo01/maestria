// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DemoGuiada, CLAVE_DEMO, CLAVE_OFERTA } from './demo-guiada'
import { almacenDeSesion, leerRecorrido } from '@/lib/recorrido'
import { DEMO as T } from '@/lib/textos'

const empujar = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: empujar }) }))

let ejemplos: { materiaId: number; materia: string; grupoId: number | null }[]
let llamadas: string[]

function red(opciones: { disponible?: boolean; falla?: boolean } = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const metodo = init?.method ?? 'GET'
      llamadas.push(`${metodo} ${url}`)
      if (url === '/api/teacher/ejemplo') {
        if (metodo === 'POST') {
          if (opciones.falla) return new Response('{}', { status: 500 })
          ejemplos = [{ materiaId: 1, materia: 'Matemática', grupoId: 7 }]
          return new Response(JSON.stringify(ejemplos[0]))
        }
        if (metodo === 'DELETE') {
          ejemplos = []
          return new Response(JSON.stringify({ borradas: 1 }))
        }
        return new Response(JSON.stringify({ disponible: opciones.disponible ?? true, ejemplos }))
      }
      return new Response('{}', { status: 404 })
    }),
  )
}

beforeEach(() => {
  ejemplos = []
  llamadas = []
  window.localStorage.clear()
  window.sessionStorage.clear()
  empujar.mockClear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('DemoGuiada (AN2)', () => {
  it('la primera vez ofrece la demo; «Ver la demo» crea el ejemplo, arranca el recorrido y navega', async () => {
    red()
    render(<DemoGuiada />)
    fireEvent.click(await screen.findByRole('button', { name: T.oferta.ver }))
    await waitFor(() => expect(empujar).toHaveBeenCalledWith('/teacher?seccion=materias'))
    expect(llamadas).toContain('POST /api/teacher/ejemplo')
    // Nada de IA: sólo el endpoint de ejemplo.
    expect(llamadas.every((l) => l.endsWith('/api/teacher/ejemplo'))).toBe(true)
    const recorrido = leerRecorrido(almacenDeSesion())
    expect(recorrido?.pasos).toHaveLength(7)
    expect(recorrido?.pasos.some((p) => p.ruta.includes('/teacher/grupos/7'))).toBe(true)
    expect(window.localStorage.getItem(CLAVE_DEMO)).toBe('iniciada')
  })

  it('si el ejemplo ya existe no lo vuelve a crear', async () => {
    ejemplos = [{ materiaId: 1, materia: 'Matemática', grupoId: 9 }]
    red()
    window.localStorage.setItem(CLAVE_DEMO, 'iniciada')
    render(<DemoGuiada />)
    fireEvent.click(await screen.findByRole('button', { name: T.fin.verDeNuevo }))
    await waitFor(() => expect(empujar).toHaveBeenCalled())
    expect(llamadas).not.toContain('POST /api/teacher/ejemplo')
  })

  it('«Ahora no» se recuerda', async () => {
    red()
    const { unmount } = render(<DemoGuiada />)
    fireEvent.click(await screen.findByRole('button', { name: T.oferta.ahoraNo }))
    expect(screen.queryByText(T.oferta.titulo)).toBeNull()
    expect(window.localStorage.getItem(CLAVE_OFERTA)).toBe('no')
    unmount()
    render(<DemoGuiada />)
    await waitFor(() => expect(llamadas.length).toBeGreaterThan(1))
    expect(screen.queryByText(T.oferta.titulo)).toBeNull()
  })

  it('sin la migración del ejemplo no ofrece nada', async () => {
    red({ disponible: false })
    render(<DemoGuiada />)
    await waitFor(() => expect(llamadas.length).toBe(1))
    expect(screen.queryByText(T.oferta.titulo)).toBeNull()
  })

  it('si no se puede armar, avisa y no navega', async () => {
    red({ falla: true })
    render(<DemoGuiada />)
    fireEvent.click(await screen.findByRole('button', { name: T.oferta.ver }))
    expect((await screen.findByRole('alert')).textContent).toBe(T.oferta.noSePudo)
    expect(empujar).not.toHaveBeenCalled()
  })

  it('al final: «Ahora con tu materia» lleva a crearla y «Borrar los datos de ejemplo» borra', async () => {
    ejemplos = [{ materiaId: 1, materia: 'Matemática', grupoId: 9 }]
    red()
    window.localStorage.setItem(CLAVE_DEMO, 'iniciada')
    render(<DemoGuiada />)
    fireEvent.click(await screen.findByRole('button', { name: T.fin.conTuMateria }))
    expect(empujar).toHaveBeenCalledWith('/teacher?seccion=materias')
    expect(leerRecorrido(almacenDeSesion())?.pasos[0].objetivo).toBe('crear-materia')
    fireEvent.click(screen.getByRole('button', { name: T.fin.borrar }))
    await waitFor(() => expect(llamadas).toContain('DELETE /api/teacher/ejemplo'))
    await waitFor(() => expect(screen.queryByText(T.fin.titulo)).toBeNull())
  })
})

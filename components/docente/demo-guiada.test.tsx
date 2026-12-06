// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AccionesDeLaDemo, DemoGuiada, ItemVerLaDemo, CLAVE_DEMO, CLAVE_OFERTA, CLAVE_FALLO_DEMO } from './demo-guiada'
import { AvisoDeEjemplo } from './materia-de-ejemplo'
import { DropdownMenu, DropdownMenuContent } from '@/components/ui/dropdown-menu'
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

  it('con la demo iniciada hay UN solo aviso: el de ejemplo, con un solo «borrar» y las acciones de la demo', async () => {
    ejemplos = [{ materiaId: 1, materia: 'Matemática', grupoId: 9 }]
    red()
    window.localStorage.setItem(CLAVE_DEMO, 'iniciada')
    render(
      <>
        <DemoGuiada />
        <AvisoDeEjemplo acciones={<AccionesDeLaDemo />} />
      </>,
    )
    fireEvent.click(await screen.findByRole('button', { name: T.fin.conTuMateria }))
    expect(empujar).toHaveBeenCalledWith('/teacher?seccion=materias')
    expect(leerRecorrido(almacenDeSesion())?.pasos[0].objetivo).toBe('crear-materia')
    expect(screen.getAllByRole('button', { name: /Borrar/ })).toHaveLength(1)
    expect(screen.getByText(T.fin.titulo)).toBeTruthy()
    // Una sola invitación: el aviso trae sólo «Ahora con tu materia» y «Borrar»; ver la demo de nuevo y el grupo están en el menú.
    expect(screen.queryByRole('button', { name: /Ver la demo/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /grupo/i })).toBeNull()
    expect(screen.getAllByRole('button')).toHaveLength(2)
    expect(llamadas).not.toContain('POST /api/teacher/ejemplo')
  })

  it('si el menú no puede armar la demo, lleva al inicio y ahí se ve el error', async () => {
    red({ falla: true })
    const { unmount } = render(
      <DropdownMenu open>
        <DropdownMenuContent>
          <ItemVerLaDemo />
        </DropdownMenuContent>
      </DropdownMenu>,
    )
    fireEvent.click(await screen.findByRole('menuitem', { name: new RegExp(T.menu) }))
    await waitFor(() => expect(empujar).toHaveBeenCalledWith('/teacher'))
    expect(window.sessionStorage.getItem(CLAVE_FALLO_DEMO)).toBe('1')
    unmount()
    window.localStorage.setItem(CLAVE_OFERTA, 'no')
    render(<DemoGuiada />)
    expect((await screen.findByRole('alert')).textContent).toBe(T.oferta.noSePudo)
  })
})

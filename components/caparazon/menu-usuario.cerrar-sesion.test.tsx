// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { signOut } from 'next-auth/react'
import { MenuUsuario } from './menu-usuario'
import { claveDePendiente } from '@/lib/guardado-pendiente'
import { claveDelBorrador } from '@/lib/borrador-tp'
import { claveLocal } from '@/lib/borrador-local'

/**
 * LS479c · Cerrar sesión a propósito descarta los pendientes de ESA persona del dispositivo y no los de otra. Si el id no se
 * conoce ni llega en un segundo, no se borra nada (serían pendientes de otra persona en una compu compartida) y la sesión se cierra igual.
 */
const viewer = vi.hoisted(() => ({ conocido: null as string | null, obtener: vi.fn<() => Promise<string | null>>() }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'authenticated', update: vi.fn() }), signOut: vi.fn(async () => undefined) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/teacher', useSearchParams: () => new URLSearchParams() }))
vi.mock('@/lib/viewer-cliente', () => ({ viewerIdConocido: () => viewer.conocido, obtenerViewerId: () => viewer.obtener() }))

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.releasePointerCapture = () => {}
  Element.prototype.scrollIntoView = () => {}
})
beforeEach(() => {
  window.localStorage.clear()
  window.localStorage.setItem(claveDePendiente('ana', 'a1'), '{}')
  window.localStorage.setItem(claveDePendiente('bruno', 'b1'), '{}')
  viewer.conocido = null
  viewer.obtener = vi.fn(async () => null)
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

async function cerrarSesion() {
  const usuario = userEvent.setup({ delay: null })
  render(<MenuUsuario nombre="Ana" email={null} rol="ALUMNO" vistaPrevia={false} />)
  await usuario.click(screen.getByRole('button', { name: 'Abrir el menú de tu cuenta' }))
  await usuario.click(await screen.findByRole('menuitem', { name: 'Cerrar sesión' }))
  await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1))
}

describe('MenuUsuario · LS479c · cerrar sesión y los pendientes', () => {
  it('con el id conocido descarta los pendientes de esa persona y no los de otra', async () => {
    viewer.conocido = 'ana'
    await cerrarSesion()
    expect(window.localStorage.getItem(claveDePendiente('ana', 'a1'))).toBeNull()
    expect(window.localStorage.getItem(claveDePendiente('bruno', 'b1'))).not.toBeNull()
  })

  it('EQB7.5 · con el id conocido borra los borradores de formularios de esa persona y no los de otra', async () => {
    window.localStorage.setItem(claveLocal('ana', 'materia-1'), '{}')
    window.localStorage.setItem(claveLocal('bruno', 'materia-1'), '{}')
    viewer.conocido = 'ana'
    await cerrarSesion()
    expect(window.localStorage.getItem(claveLocal('ana', 'materia-1'))).toBeNull()
    expect(window.localStorage.getItem(claveLocal('bruno', 'materia-1'))).not.toBeNull()
  })

  it('sin el id a mano lo espera y descarta con el que llega', async () => {
    viewer.obtener = vi.fn(async () => 'ana')
    await cerrarSesion()
    expect(viewer.obtener).toHaveBeenCalled()
    expect(window.localStorage.getItem(claveDePendiente('ana', 'a1'))).toBeNull()
    expect(window.localStorage.getItem(claveDePendiente('bruno', 'b1'))).not.toBeNull()
  })

  it('si el id no llega, NO borra nada y cierra la sesión igual', async () => {
    viewer.obtener = vi.fn(() => new Promise<string | null>(() => {})) // nunca llega: gana el tope de 1 s
    await cerrarSesion()
    expect(window.localStorage.getItem(claveDePendiente('ana', 'a1'))).not.toBeNull()
    expect(window.localStorage.getItem(claveDePendiente('bruno', 'b1'))).not.toBeNull()
  })

  it('L63 · se lleva lo elegido al armar una tarea, aun sin id', async () => {
    window.sessionStorage.setItem('maestria:armar:ana:5', '{}')
    await cerrarSesion()
    expect(window.sessionStorage.getItem('maestria:armar:ana:5')).toBeNull()
  })

  it('DA2 · cierra la sesión borrando los borradores del TP, aun sin id, y no otras claves', async () => {
    const clave = claveDelBorrador(1, 'caso', ['a'])
    window.localStorage.setItem(clave, '{}')
    viewer.obtener = vi.fn(() => new Promise<string | null>(() => {}))
    await cerrarSesion()
    expect(window.localStorage.getItem(clave)).toBeNull()
    expect(window.localStorage.getItem(claveDePendiente('bruno', 'b1'))).not.toBeNull()
  })
})

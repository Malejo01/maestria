// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { signOut } from 'next-auth/react'
import { BorrarCuenta } from './borrar-cuenta'
import { olvidarLecturas } from '@/lib/pedir-json'

vi.mock('next-auth/react', () => ({ signOut: vi.fn(async () => {}) }))
const limpiar = vi.fn()
vi.mock('@/lib/limpiar-navegador', () => ({ limpiarLoDeLaPersona: (id: string) => limpiar(id) }))

const perdida = {
  docente: { materias: 2, tareas: 5, grupos: 1, cursosDelInstituto: 0, alumnos: 12, intentosDeAlumnos: 30, intentosDeInvitados: 4 },
  alumno: { tareasEntregadas: 0, intentos: 0, materiasPersonales: 0, grupos: 0 },
  planVigente: null,
}
const fetchMock = vi.fn()
const responder = (bloqueos: string[]) =>
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) =>
    Response.json(init?.method === 'DELETE' ? { ok: true } : { perdida, bloqueos }),
  )

beforeEach(() => vi.stubGlobal('fetch', fetchMock))
afterEach(() => {
  cleanup()
  olvidarLecturas()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

const abrir = async () => {
  const usuario = userEvent.setup({ delay: null })
  render(<BorrarCuenta userId="u1" email="irina@x.com" />)
  await usuario.click(await screen.findByRole('button', { name: 'Borrar mi cuenta' }))
  return usuario
}

describe('EQE2.2 · borrar la cuenta', () => {
  it('cuenta lo que se pierde con sus números', async () => {
    responder([])
    render(<BorrarCuenta userId="u1" email={null} />)
    expect(await screen.findByText('2 materias')).toBeTruthy()
    expect(screen.getByText('5 tareas guardadas')).toBeTruthy()
    expect(screen.getByText('12 alumnos se quedan sin tus cursos')).toBeTruthy()
    expect(screen.queryByText('Lo que hiciste como alumno')).toBeNull()
  })

  it.each([[true, 1], [undefined, 0]])('EQE4 · lo que queda del consumo se dice solo si se conserva (%s)', async (consumoSeConserva, veces) => {
    fetchMock.mockImplementation(async () => Response.json({ perdida: { ...perdida, consumoSeConserva }, bloqueos: [] }))
    render(<BorrarCuenta userId="u1" email={null} />)
    await screen.findByText('2 materias')
    expect(screen.queryAllByText(/Queda un registro de cuánto usaste la IA/)).toHaveLength(veces)
  })

  it.each([[true, 1], [undefined, 0]])('EQE5.1 · dice que los beneficios no vuelven solo si se conservan (%s)', async (beneficiosSeConservan, veces) => {
    fetchMock.mockImplementation(async () => Response.json({ perdida: { ...perdida, beneficiosSeConservan }, bloqueos: [] }))
    render(<BorrarCuenta userId="u1" email={null} />)
    await screen.findByText('2 materias')
    expect(screen.queryAllByText(/Los descuentos y lo gratis que ya usaste no vuelven/)).toHaveLength(veces)
  })

  it('el diálogo abre con el foco en cancelar y sin la palabra no manda nada', async () => {
    responder([])
    const usuario = await abrir()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Quedarme con mi cuenta' }))
    await usuario.click(screen.getByRole('button', { name: 'Borrar para siempre' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Escribí BORRAR para confirmar.')
    const campo = screen.getByLabelText('Para confirmar, escribí BORRAR')
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(document.getElementById(campo.getAttribute('aria-describedby')!)?.textContent).toBe('Escribí BORRAR para confirmar.')
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toEqual([])
  })

  it('con la palabra: borra, limpia lo del navegador y cierra la sesión hacia la pantalla pública', async () => {
    responder([])
    const usuario = await abrir()
    await usuario.type(screen.getByLabelText('Para confirmar, escribí BORRAR'), 'BORRAR')
    await usuario.click(screen.getByRole('button', { name: 'Borrar para siempre' }))
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/cuenta-borrada' }))
    expect(limpiar).toHaveBeenCalledWith('u1')
    const [, pedido] = fetchMock.mock.calls.find(([, init]) => init?.method === 'DELETE')!
    expect(JSON.parse(pedido.body)).toEqual({ confirmacion: 'BORRAR' })
  })

  it('EQE3 · Escape cierra la confirmación y el foco vuelve al botón que la abrió', async () => {
    responder([])
    const usuario = await abrir()
    await usuario.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Borrar mi cuenta' })))
  })

  it('EQE3 · con un pago pendiente no suma «tiene pagos»: pedía dos cosas distintas', async () => {
    responder(['pago_pendiente', 'tiene_pagos'])
    render(<BorrarCuenta userId="u1" email={null} />)
    expect(await screen.findByText(/Tenés un pago pendiente/)).toBeTruthy()
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })

  it('frenada: dice el motivo, ofrece escribir a soporte y no muestra el botón', async () => {
    responder(['pago_pendiente'])
    render(<BorrarCuenta userId="u1" email={null} />)
    expect(await screen.findByText(/Tenés un pago pendiente/)).toBeTruthy()
    expect(screen.getByRole('link').getAttribute('href')).toMatch(/^mailto:/)
    expect(screen.queryByRole('button', { name: 'Borrar mi cuenta' })).toBeNull()
  })
})

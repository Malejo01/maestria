// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }))

import { DocentesDelInstituto } from './docentes-del-instituto'
import { INSTITUCION as T } from '@/lib/textos'

const DOCENTES = [
  { nombre: 'Docente Uno', esCoordinacion: false },
  { nombre: 'Docente Dos', esCoordinacion: true },
]
const INVITACIONES = [{ id: 7, creada: '20 de diciembre', vence: '27 de diciembre', vencida: false }]
const fetchSim = vi.fn()

beforeEach(() => {
  refresh.mockClear()
  fetchSim.mockReset()
  fetchSim.mockResolvedValue(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetchSim)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const montar = (invitaciones = INVITACIONES) => render(<DocentesDelInstituto institucionId={4} invitaciones={invitaciones} docentes={DOCENTES} />)

describe('DocentesDelInstituto', () => {
  it('lista las docentes, marca la coordinación y no ofrece «Quitar»', () => {
    montar()
    expect(screen.getByText('Docente Uno')).toBeTruthy()
    expect(screen.getByText(T.gestion.docentes.coordinacion)).toBeTruthy()
    expect(screen.queryByRole('button', { name: new RegExp(T.gestion.docentes.quitar) })).toBeNull()
  })

  it('«Generar link» pide a la ruta del admin de ese instituto', async () => {
    fetchSim.mockResolvedValue(new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-28T12:00:00.000Z' }), { status: 200 }))
    montar()
    fireEvent.click(screen.getByRole('button', { name: T.invitar.boton }))
    await screen.findByText(T.invitar.listo)
    expect(fetchSim).toHaveBeenCalledWith('/api/admin/instituciones/portal/4/invitaciones', { method: 'POST' })
  })

  it('revocar pide confirmación, llama a DELETE de ese instituto y recarga', async () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: T.gestion.pendientes.revocar }))
    expect(fetchSim).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: T.gestion.pendientes.revocarDialogo.si }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(fetchSim).toHaveBeenCalledWith('/api/admin/instituciones/portal/4/invitaciones/7', { method: 'DELETE' })
  })

  it('«No revocar» no llama a nada', async () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: T.gestion.pendientes.revocar }))
    fireEvent.click(await screen.findByRole('button', { name: T.gestion.pendientes.revocarDialogo.no }))
    expect(fetchSim).not.toHaveBeenCalled()
  })

  it('sin invitaciones dice que no hay, y un fallo de revocar muestra el aviso', async () => {
    const { unmount } = montar([])
    expect(screen.getByText(T.gestion.pendientes.vacio)).toBeTruthy()
    unmount()
    fetchSim.mockResolvedValue(new Response(null, { status: 500 }))
    montar()
    fireEvent.click(screen.getByRole('button', { name: T.gestion.pendientes.revocar }))
    fireEvent.click(await screen.findByRole('button', { name: T.gestion.pendientes.revocarDialogo.si }))
    expect(await screen.findByText(T.gestion.pendientes.error)).toBeTruthy()
  })

  it('CW7 · con un link nuevo a la vista no dice «No hay invitaciones sin usar» y recarga la lista', async () => {
    fetchSim.mockResolvedValue(new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-28T12:00:00.000Z' }), { status: 200 }))
    montar([])
    expect(screen.getByText(T.gestion.pendientes.vacio)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.invitar.boton }))
    await screen.findByText(T.invitar.listo)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(T.gestion.pendientes.vacio)).toBeNull()
    expect(screen.getByDisplayValue(/\/teacher\/institucion\/unirse\/abc$/)).toBeTruthy()
  })

  it('CW7 · si generar el link falla, no recarga y el vacío sigue', async () => {
    fetchSim.mockResolvedValue(new Response(null, { status: 500 }))
    montar([])
    fireEvent.click(screen.getByRole('button', { name: T.invitar.boton }))
    await screen.findByText(T.invitar.error)
    expect(refresh).not.toHaveBeenCalled()
    expect(screen.getByText(T.gestion.pendientes.vacio)).toBeTruthy()
  })

  it('CW7 · al revocar con éxito se reinicia: sin invitaciones vuelve a decir que no hay', async () => {
    fetchSim.mockResolvedValueOnce(new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-28T12:00:00.000Z' }), { status: 200 }))
    const { rerender } = montar()
    fireEvent.click(screen.getByRole('button', { name: T.invitar.boton }))
    await screen.findByText(T.invitar.listo)
    fireEvent.click(screen.getByRole('button', { name: T.gestion.pendientes.revocar }))
    fireEvent.click(await screen.findByRole('button', { name: T.gestion.pendientes.revocarDialogo.si }))
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(2))
    rerender(<DocentesDelInstituto institucionId={4} invitaciones={[]} docentes={DOCENTES} />)
    expect(screen.getByText(T.gestion.pendientes.vacio)).toBeTruthy()
  })
})

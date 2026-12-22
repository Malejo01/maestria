// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }))

import { CalendarioDelInstituto } from './calendario-del-instituto'
import { ADMIN_INSTITUCIONES as T } from '@/lib/textos'

const C = T.calendario
const MESA = { tipo: 'mesa' as const, nombre: 'Mesa de febrero', desde: '2027-02-08', hasta: '2027-03-12' }
const fetchSim = vi.fn()

beforeEach(() => {
  refresh.mockClear()
  fetchSim.mockReset()
  fetchSim.mockResolvedValue(new Response(JSON.stringify({ id: 4 }), { status: 200 }))
  vi.stubGlobal('fetch', fetchSim)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const montar = (calendario = [MESA], conCalendario = true) => render(<CalendarioDelInstituto institucionId={4} calendario={calendario} conCalendario={conCalendario} />)
const ultimoCuerpo = () => JSON.parse(fetchSim.mock.calls.at(-1)![1].body as string)

describe('COM4b · CalendarioDelInstituto', () => {
  it('sin la 081 dice que falta la migración y no ofrece guardar', () => {
    montar([], false)
    expect(screen.getByText(C.faltaMigracion)).toBeTruthy()
    expect(screen.queryByRole('button', { name: C.guardar })).toBeNull()
  })

  it('con el calendario vacío avisa que no se ofrecen pases', () => {
    montar([])
    expect(screen.getByText(C.vacio)).toBeTruthy()
  })

  it('muestra los turnos cargados', () => {
    montar()
    expect((screen.getByLabelText(C.nombre) as HTMLInputElement).value).toBe('Mesa de febrero')
    expect((screen.getByLabelText(C.desde) as HTMLInputElement).value).toBe('2027-02-08')
    expect(screen.queryByText(C.vacio)).toBeNull()
  })

  it('agrega una mesa y un cuatrimestre, guarda y refresca', async () => {
    montar([])
    fireEvent.click(screen.getByRole('button', { name: C.agregar }))
    fireEvent.change(screen.getByLabelText(C.nombre), { target: { value: 'Mesa de julio' } })
    fireEvent.change(screen.getByLabelText(C.desde), { target: { value: '2027-07-05' } })
    fireEvent.change(screen.getByLabelText(C.hasta), { target: { value: '2027-07-16' } })
    fireEvent.click(screen.getByRole('button', { name: C.agregar }))
    const filas = screen.getAllByRole('listitem')
    fireEvent.change(within(filas[1]).getByLabelText(C.tipo), { target: { value: 'cuatrimestre' } })
    fireEvent.change(within(filas[1]).getByLabelText(C.nombre), { target: { value: 'Primer cuatrimestre' } })
    fireEvent.change(within(filas[1]).getByLabelText(C.desde), { target: { value: '2027-03-15' } })
    fireEvent.change(within(filas[1]).getByLabelText(C.hasta), { target: { value: '2027-07-02' } })
    fireEvent.click(screen.getByRole('button', { name: C.guardar }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(fetchSim.mock.calls.at(-1)![0]).toBe('/api/admin/instituciones/portal/4')
    expect(fetchSim.mock.calls.at(-1)![1].method).toBe('PATCH')
    expect(ultimoCuerpo()).toEqual({
      calendario: [
        { tipo: 'mesa', nombre: 'Mesa de julio', desde: '2027-07-05', hasta: '2027-07-16' },
        { tipo: 'cuatrimestre', nombre: 'Primer cuatrimestre', desde: '2027-03-15', hasta: '2027-07-02' },
      ],
    })
    expect(screen.getByText(C.guardado)).toBeTruthy()
  })

  it('una fecha imposible muestra el error al lado del campo y no pide nada', () => {
    montar()
    const desde = screen.getByLabelText(C.desde) as HTMLInputElement
    fireEvent.change(desde, { target: { value: '2027-02-30' } })
    fireEvent.click(screen.getByRole('button', { name: C.guardar }))
    expect(fetchSim).not.toHaveBeenCalled()
    expect(desde.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText(C.errores.fecha)).toBeTruthy()
  })

  it('desde después de hasta marca el campo Hasta', () => {
    montar()
    fireEvent.change(screen.getByLabelText(C.desde), { target: { value: '2027-04-01' } })
    fireEvent.click(screen.getByRole('button', { name: C.guardar }))
    expect((screen.getByLabelText(C.hasta) as HTMLInputElement).getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText(C.errores.orden)).toBeTruthy()
  })

  it('quitar un turno lo saca de lo que se guarda', async () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: C.quitar(MESA.nombre) }))
    expect(screen.getByText(C.vacio)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: C.guardar }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalled())
    expect(ultimoCuerpo()).toEqual({ calendario: [] })
  })

  it('al quitar un turno, el foco va a «Agregar»', () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: C.quitar(MESA.nombre) }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: C.agregar }))
  })

  it('cada fecha tiene su ayuda visible con el formato y no hay alerta sin texto', () => {
    montar()
    expect(screen.getAllByText(C.fechaAyuda)).toHaveLength(2)
    expect(document.querySelectorAll('[role="alert"]')).toHaveLength(0)
  })

  it('no deja pasar de 12 turnos', () => {
    montar()
    for (let i = 0; i < 11; i++) fireEvent.click(screen.getByRole('button', { name: C.agregar }))
    expect((screen.getByRole('button', { name: C.agregar }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getAllByRole('listitem')).toHaveLength(12)
  })

  it('el error de la ruta se muestra y no refresca', async () => {
    fetchSim.mockResolvedValue(new Response(JSON.stringify({ error: C.errores.pisa, campo: 'calendario', motivo: 'pisa', indice: 0 }), { status: 400 }))
    montar()
    fireEvent.click(screen.getByRole('button', { name: C.guardar }))
    await waitFor(() => expect(screen.getByText(C.errores.pisa)).toBeTruthy())
    expect(refresh).not.toHaveBeenCalled()
  })
})

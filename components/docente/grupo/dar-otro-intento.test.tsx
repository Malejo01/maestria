// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DarOtroIntento } from './dar-otro-intento'

const fetchMock = vi.fn()
beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => Response.json({ ok: true }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const montar = (vencida: boolean, intentos = 1) => {
  const alDar = vi.fn()
  render(<DarOtroIntento grupoId={4} tareaId={9} tarea="Fracciones" alumno={{ userId: 'u1', nombre: 'Ana', intentos }} vencida={vencida} alCerrar={vi.fn()} alDar={alDar} devolverElFoco={vi.fn()} />)
  return alDar
}

describe('EQE6.1 · Darle otro intento', () => {
  it('abierta: dice qué pasa con lo que ya entregó y lo manda para ese alumno', async () => {
    const alDar = montar(false)
    expect(screen.getByText(/Lo que ya entregó queda, y vale su mejor nota/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Dárselo' }))
    await waitFor(() => expect(alDar).toHaveBeenCalledWith(expect.stringContaining('Ana ya puede hacerla de nuevo')))
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/teacher/classrooms/4/assignments/9/otro-intento')
    expect(JSON.parse(init.body)).toEqual({ userId: 'u1' })
  })

  it('cerrada: sin fecha no se puede; con un atajo, la manda', async () => {
    const alDar = montar(true, 0)
    const boton = screen.getByRole('button', { name: 'Dárselo' }) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    await userEvent.click(screen.getByRole('group').querySelectorAll('button')[1])
    await userEvent.click(boton)
    await waitFor(() => expect(alDar).toHaveBeenCalledWith(expect.stringContaining('hasta el')))
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).hasta).toMatch(/Z$/)
  })

  it('si ya podía hacerla, no anuncia una fecha que no se guardó', async () => {
    fetchMock.mockImplementation(async () => Response.json({ ok: true, yaPodia: true }))
    const alDar = montar(false)
    await userEvent.click(screen.getByRole('button', { name: 'Dárselo' }))
    await waitFor(() => expect(alDar).toHaveBeenCalledWith('Ana ya podía hacerla: no cambió nada.'))
  })

  it('si venció con la planilla abierta, pide la fecha', async () => {
    fetchMock.mockImplementation(async () => Response.json({ error: 'La tarea ya cerró: elegí hasta cuándo la puede hacer.', codigo: 'falta-hasta' }, { status: 400 }))
    montar(false)
    expect(screen.queryByRole('group')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Dárselo' }))
    expect(await screen.findByRole('group')).toBeTruthy()
    expect(document.body.textContent).toContain('elegí hasta cuándo')
  })

  it('si falla, lo dice y no se cierra', async () => {
    fetchMock.mockImplementation(async () => Response.json({ error: 'En esta tarea no se puede dar otro intento.' }, { status: 409 }))
    const alDar = montar(false)
    await userEvent.click(screen.getByRole('button', { name: 'Dárselo' }))
    expect((await screen.findByRole('alert')).textContent).toContain('no se puede dar otro intento')
    expect(alDar).not.toHaveBeenCalled()
  })
})

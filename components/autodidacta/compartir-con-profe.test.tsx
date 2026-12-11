// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))

import { CompartirConProfe } from './compartir-con-profe'

beforeEach(() => {
  pedirJson.mockReset()
  pedirJson.mockImplementation(async (_u: string, init?: RequestInit) =>
    init?.method === 'PUT' ? { data: { compartir: JSON.parse(init.body as string).compartir } } : { data: { deProgramaCompartido: true, compartir: true } },
  )
})
afterEach(cleanup)

describe('CompartirConProfe (BR3)', () => {
  it('en una materia que no viene de un programa no dibuja nada', async () => {
    pedirJson.mockResolvedValue({ data: { deProgramaCompartido: false, compartir: false } })
    render(<CompartirConProfe materiaId={7} />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalled())
    expect(screen.queryByRole('heading')).toBeNull()
  })
  it('dice qué se comparte y qué no, y el estado actual', async () => {
    render(<CompartirConProfe materiaId={7} />)
    expect(await screen.findByRole('heading', { name: 'Compartir con tu profe' })).toBeTruthy()
    expect(screen.getByText(/Estás compartiendo tu progreso/)).toBeTruthy()
    expect(screen.getByText(/No ve tus respuestas/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sí' }).getAttribute('aria-pressed')).toBe('true')
  })
  it('«No» retira el consentimiento y lo anuncia', async () => {
    render(<CompartirConProfe materiaId={7} />)
    await userEvent.click(await screen.findByRole('button', { name: 'No' }))
    expect(await screen.findByText(/dejaste de compartir/)).toBeTruthy()
    const put = pedirJson.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === 'PUT')!
    expect(put[0]).toBe('/api/autodidacta/7/compartir')
    expect(JSON.parse((put[1] as RequestInit).body as string)).toEqual({ compartir: false })
    expect(screen.getByText(/No estás compartiendo/)).toBeTruthy()
  })
  it('si falla, lo dice y no cambia el estado', async () => {
    pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => (init?.method === 'PUT' ? { error: 'x' } : { data: { deProgramaCompartido: true, compartir: true } }))
    render(<CompartirConProfe materiaId={7} />)
    await userEvent.click(await screen.findByRole('button', { name: 'No' }))
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo guardar')
    expect(screen.getByText(/Estás compartiendo/)).toBeTruthy()
  })
  it('si el programa ya no está pero seguía compartiendo, se dibuja solo con la opción de dejar de compartir', async () => {
    pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => (init?.method === 'PUT' ? { data: { compartir: false } } : { data: { deProgramaCompartido: false, compartir: true } }))
    render(<CompartirConProfe materiaId={7} />)
    expect(await screen.findByText('El programa ya no está; podés dejar de compartir.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Sí' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'No' }))
    expect(await screen.findByText(/dejaste de compartir/)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Compartir con tu profe' })).toBeNull()
  })
  it('sin programa y sin compartir, no dibuja nada', async () => {
    pedirJson.mockResolvedValue({ data: { deProgramaCompartido: false, compartir: false } })
    render(<CompartirConProfe materiaId={7} />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalled())
    expect(screen.queryByRole('heading')).toBeNull()
  })
  it('si falla después de un aviso, el «Listo» viejo no queda junto al error', async () => {
    render(<CompartirConProfe materiaId={7} />)
    await userEvent.click(await screen.findByRole('button', { name: 'No' }))
    await screen.findByText(/dejaste de compartir/)
    pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => (init?.method === 'PUT' ? { error: 'x' } : { data: { deProgramaCompartido: true, compartir: false } }))
    await userEvent.click(screen.getByRole('button', { name: 'Sí' }))
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo guardar')
    expect(screen.queryByText(/dejaste de compartir/)).toBeNull()
  })
})

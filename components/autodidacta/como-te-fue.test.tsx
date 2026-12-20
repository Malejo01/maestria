// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }))
const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))

import { ComoTeFue } from './como-te-fue'

beforeEach(() => {
  push.mockReset()
  pedirJson.mockReset()
})
afterEach(cleanup)

describe('ComoTeFue (BK3)', () => {
  it('pregunta con tres botones', () => {
    render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
    expect(screen.getByRole('heading', { name: '¿Cómo te fue?' })).toBeTruthy()
    for (const n of ['Aprobé', 'No aprobé', 'Todavía no rendí']) expect(screen.getByRole('button', { name: n })).toBeTruthy()
  })

  it('L6 · los tres botones son iguales (secundarios): ninguno parece elegido de antemano', () => {
    render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
    const clases = ['Aprobé', 'No aprobé', 'Todavía no rendí'].map((n) => screen.getByRole('button', { name: n }).className)
    expect(new Set(clases).size).toBe(1)
    expect(clases[0]).toContain('border-borde-control')
    expect(clases[0]).not.toContain('bg-accion ')
  })

  it('«Aprobé» archiva la materia y vuelve a la lista', async () => {
    pedirJson.mockResolvedValue({ data: { archivada: true } })
    render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Aprobé' }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/autodidacta?aprobada=1'))
    const [url, init] = pedirJson.mock.calls[0]
    expect(url).toBe('/api/autodidacta/7')
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ archivar: true })
  })

  it('si archivar falla, lo dice y no se va', async () => {
    pedirJson.mockResolvedValue({ error: 'x' })
    render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Aprobé' }))
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo archivar')
    expect(push).not.toHaveBeenCalled()
  })

  it('«No aprobé» y «Todavía no rendí» piden la fecha nueva, con el formulario ya abierto', async () => {
    for (const nombre of ['No aprobé', 'Todavía no rendí']) {
      const { unmount } = render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
      await userEvent.click(screen.getByRole('button', { name: nombre }))
      expect(screen.getByText('Fecha nueva del examen')).toBeTruthy()
      expect(pedirJson).not.toHaveBeenCalled()
      unmount()
    }
  })

  it('al abrir el formulario el foco cae en el campo de fecha', async () => {
    const { container } = render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'No aprobé' }))
    expect(document.activeElement).toBe(container.querySelector('input[type="date"]'))
  })

  it('«Cancelar» vuelve a la pregunta con los tres botones', async () => {
    render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Todavía no rendí' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    for (const n of ['Aprobé', 'No aprobé', 'Todavía no rendí']) expect(screen.getByRole('button', { name: n })).toBeTruthy()
  })

  it('al guardar la fecha nueva se relee el plan', async () => {
    pedirJson.mockResolvedValue({ data: { fechaExamen: '2027-02-10', pase: null, resultado: 'sin-pase' } })
    const alCambiar = vi.fn()
    const { container } = render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={alCambiar} />)
    await userEvent.click(screen.getByRole('button', { name: 'No aprobé' }))
    const campo = container.querySelector('input[type="date"]') as HTMLInputElement
    await userEvent.type(campo, '2027-02-10')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(alCambiar).toHaveBeenCalledWith('2027-02-10', null))
    // CK7a · confirma con una sola región viva.
    expect(screen.getAllByRole('status').filter((n) => n.textContent === 'Listo, cambiamos la fecha del examen.')).toHaveLength(1)
  })
})

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }))
const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))
const captureClientInvariant = vi.fn()
vi.mock('@/lib/observability', () => ({ captureClientInvariant: (...a: unknown[]) => captureClientInvariant(...a) }))

import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { ComoTeFue } from './como-te-fue'

beforeEach(() => {
  push.mockReset()
  pedirJson.mockReset()
  captureClientInvariant.mockReset()
  pedirJson.mockResolvedValue({ data: { ok: true, guardada: true } })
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
    // COM6a: primero guarda «aprobé» y después archiva.
    const [guardado, archivado] = pedirJson.mock.calls
    expect(guardado[0]).toBe('/api/autodidacta/7/como-te-fue')
    expect(JSON.parse((guardado[1] as RequestInit).body as string)).toEqual({ resultado: 'aprobe' })
    expect(archivado[0]).toBe('/api/autodidacta/7')
    expect(JSON.parse((archivado[1] as RequestInit).body as string)).toEqual({ archivar: true })
  })

  it('si archivar falla, lo dice y no se va', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ok: true, guardada: true } }).mockResolvedValue({ error: 'x' })
    render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Aprobé' }))
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo archivar')
    expect(push).not.toHaveBeenCalled()
  })

  it('«No aprobé» y «Todavía no rendí» piden la fecha nueva, con el formulario ya abierto', async () => {
    for (const nombre of ['No aprobé', 'Todavía no rendí']) {
      const { unmount } = render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
      pedirJson.mockClear()
      await userEvent.click(screen.getByRole('button', { name: nombre }))
      expect(await screen.findByText('Fecha nueva del examen')).toBeTruthy()
      // COM6a: antes de pedir la fecha, guarda la respuesta (y nada más: no archiva).
      expect(pedirJson).toHaveBeenCalledTimes(1)
      expect(pedirJson.mock.calls[0][0]).toBe('/api/autodidacta/7/como-te-fue')
      expect(JSON.parse((pedirJson.mock.calls[0][1] as RequestInit).body as string)).toEqual({ resultado: nombre === 'No aprobé' ? 'no_aprobe' : 'no_rendi' })
      unmount()
    }
  })

  it('al abrir el formulario el foco cae en el campo de fecha', async () => {
    const { container } = render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'No aprobé' }))
    await screen.findByText('Fecha nueva del examen')
    await vaciarPromesas()
    expect(document.activeElement).toBe(container.querySelector('input[type="date"]'))
  })

  it('«Cancelar» vuelve a la pregunta con los tres botones', async () => {
    render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Todavía no rendí' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
    for (const n of ['Aprobé', 'No aprobé', 'Todavía no rendí']) expect(screen.getByRole('button', { name: n })).toBeTruthy()
  })

  it('al guardar la fecha nueva se relee el plan', async () => {
    pedirJson.mockResolvedValue({ data: { fechaExamen: '2027-02-10', pase: null, resultado: 'sin-pase' } })
    const alCambiar = vi.fn()
    const { container } = render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={alCambiar} />)
    await userEvent.click(screen.getByRole('button', { name: 'No aprobé' }))
    await screen.findByText('Fecha nueva del examen')
    pedirJson.mockResolvedValue({ data: { fechaExamen: '2027-02-10', pase: null, resultado: 'sin-pase' } })
    const campo = container.querySelector('input[type="date"]') as HTMLInputElement
    await userEvent.type(campo, '2027-02-10')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(alCambiar).toHaveBeenCalledWith('2027-02-10', null))
    // CK7a · confirma con una sola región viva.
    expect(screen.getAllByRole('status').filter((n) => n.textContent === 'Listo, cambiamos la fecha del examen.')).toHaveLength(1)
  })
})

describe('ComoTeFue (COM6a) · si el guardado falla, sigue igual que hoy', () => {
  it('«Aprobé» archiva igual y se captura sin datos de la persona', async () => {
    pedirJson.mockResolvedValueOnce({ error: 'no se pudo', codigo: 'x' }).mockResolvedValue({ data: { archivada: true } })
    render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Aprobé' }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/autodidacta?aprobada=1'))
    expect(pedirJson.mock.calls[1][0]).toBe('/api/autodidacta/7')
    expect(captureClientInvariant).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(captureClientInvariant.mock.calls[0][1])).not.toMatch(/2026-12-01|aprobe/)
  })
  it('«No aprobé» abre la fecha nueva igual', async () => {
    pedirJson.mockResolvedValue({ error: 'no se pudo' })
    render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'No aprobé' }))
    expect(await screen.findByText('Fecha nueva del examen')).toBeTruthy()
    expect(captureClientInvariant).toHaveBeenCalledTimes(1)
  })
})

describe('ComoTeFue (COM6b) · en el portal', () => {
  it('tiene los tres botones de Mauro, iguales entre sí, y ninguno es «Todavía no rendí»', () => {
    render(<ComoTeFue portal materiaId={7} />)
    expect(screen.getByRole('heading', { name: '¿Cómo te fue?' })).toBeTruthy()
    const clases = ['Aprobé', 'No aprobé', 'No rendí'].map((n) => screen.getByRole('button', { name: n }).className)
    expect(new Set(clases).size).toBe(1)
    expect(screen.queryByRole('button', { name: 'Todavía no rendí' })).toBeNull()
  })

  it('«Aprobé» guarda y NO llama al PATCH de archivar ni navega; muestra «Gracias por contarnos.»', async () => {
    render(<ComoTeFue portal materiaId={7} />)
    await userEvent.click(screen.getByRole('button', { name: 'Aprobé' }))
    expect((await screen.findAllByText('Gracias por contarnos.')).length).toBeGreaterThan(0)
    expect(pedirJson).toHaveBeenCalledTimes(1)
    expect(pedirJson.mock.calls[0][0]).toBe('/api/autodidacta/7/como-te-fue')
    expect((pedirJson.mock.calls[0][1] as RequestInit).method).toBe('POST')
    expect(JSON.parse((pedirJson.mock.calls[0][1] as RequestInit).body as string)).toEqual({ resultado: 'aprobe' })
    expect(push).not.toHaveBeenCalled()
  })

  it('«No aprobé» y «No rendí» guardan, no piden fecha y dan las gracias', async () => {
    for (const [nombre, resultado] of [['No aprobé', 'no_aprobe'], ['No rendí', 'no_rendi']] as const) {
      pedirJson.mockClear()
      const { unmount } = render(<ComoTeFue portal materiaId={7} />)
      await userEvent.click(screen.getByRole('button', { name: nombre }))
      expect((await screen.findAllByText('Gracias por contarnos.')).length).toBeGreaterThan(0)
      expect(screen.queryByText('Fecha nueva del examen')).toBeNull()
      expect(JSON.parse((pedirJson.mock.calls[0][1] as RequestInit).body as string)).toEqual({ resultado })
      unmount()
    }
  })

  it('si el guardado falla, lo dice, se captura sin datos y se puede probar de nuevo', async () => {
    pedirJson.mockResolvedValueOnce({ error: 'no se pudo', codigo: 'x' })
    render(<ComoTeFue portal materiaId={7} />)
    await userEvent.click(screen.getByRole('button', { name: 'No rendí' }))
    expect((await screen.findByRole('alert')).textContent).toContain('No pudimos guardar tu respuesta')
    expect(captureClientInvariant).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Gracias por contarnos.')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'No rendí' }))
    expect((await screen.findAllByText('Gracias por contarnos.')).length).toBeGreaterThan(0)
  })

  it('200 con guardada: false: la tarjeta se cierra sin «Gracias por contarnos.»', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true, guardada: false } })
    const { container } = render(<ComoTeFue portal materiaId={7} />)
    await userEvent.click(screen.getByRole('button', { name: 'Aprobé' }))
    await waitFor(() => expect(container.querySelector('[data-como-te-fue]')).toBeNull())
    expect(screen.queryByText('Gracias por contarnos.')).toBeNull()
  })

  it('tras contestar, el foco va a la sección de las gracias', async () => {
    const { container } = render(<ComoTeFue portal materiaId={7} />)
    await userEvent.click(screen.getByRole('button', { name: 'No rendí' }))
    await screen.findAllByText('Gracias por contarnos.')
    const seccion = container.querySelector('[data-como-te-fue]') as HTMLElement
    expect(seccion.getAttribute('tabindex')).toBe('-1')
    await waitFor(() => expect(document.activeElement).toBe(seccion))
  })
})

describe('ComoTeFue (COM6b) · en una cuenta, guardada: false sigue como en COM6a', () => {
  it('«No aprobé» abre la fecha nueva igual', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true, guardada: false } })
    render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'No aprobé' }))
    expect(await screen.findByText('Fecha nueva del examen')).toBeTruthy()
  })
})

describe('C533 · cada botón dice lo suyo mientras guarda', () => {
  const abrir = async (nombre: string) => {
    pedirJson.mockReturnValue(new Promise(() => {}))
    render(<ComoTeFue materiaId={7} fechaExamen="2026-12-01" alCambiarLaFecha={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: nombre }))
    return screen.getAllByRole('button')
  }

  it.each([
    ['Aprobé', ['Archivando…', 'No aprobé', 'Todavía no rendí']],
    ['No aprobé', ['Aprobé', 'Guardando…', 'Todavía no rendí']],
    ['Todavía no rendí', ['Aprobé', 'No aprobé', 'Guardando…']],
  ])('al tocar «%s»', async (nombre, textos) => {
    const botones = await abrir(nombre)
    expect(botones.map((b) => b.textContent)).toEqual(textos)
    expect(botones.every((b) => (b as HTMLButtonElement).disabled)).toBe(true)
  })
})

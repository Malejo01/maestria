// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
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
    await vaciarPromesas()
    expect(screen.queryByRole('heading')).toBeNull()
  })
  it('dice qué se comparte y qué no, y el estado actual', async () => {
    render(<CompartirConProfe materiaId={7} />)
    expect(await screen.findByRole('heading', { name: 'Compartir con tu profe' })).toBeTruthy()
    expect(screen.getByText(/Estás compartiendo tu progreso/)).toBeTruthy()
    expect(screen.getByText(/No ve tus respuestas/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sí' }).getAttribute('aria-pressed')).toBe('true')
  })
  it('LS226 · lo elegido tiene el tilde (no solo el relleno) y el otro lo tiene sin mostrar, así el ancho no cambia', async () => {
    render(<CompartirConProfe materiaId={7} />)
    const si = await screen.findByRole('button', { name: 'Sí' })
    const no = screen.getByRole('button', { name: 'No' })
    const marca = (b: HTMLElement) => b.querySelector('[data-opcion-elegida]') as Element
    expect(marca(si).getAttribute('data-opcion-elegida')).toBe('true')
    expect(marca(si).getAttribute('aria-hidden')).toBe('true')
    expect(marca(no).getAttribute('data-opcion-elegida')).toBe('false')
    expect(marca(no).getAttribute('class')).toContain('invisible')
    expect(si.getAttribute('aria-pressed')).toBe('true')
    expect(no.getAttribute('aria-pressed')).toBe('false')
  })
  it('«No» retira el consentimiento y lo anuncia', async () => {
    render(<CompartirConProfe materiaId={7} />)
    await userEvent.click(await screen.findByRole('button', { name: 'No' }))
    expect(await screen.findByText(/dejaste de compartir/)).toBeTruthy()
    const put = pedirJson.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === 'PUT')!
    expect(put[0]).toBe('/api/autodidacta/7/compartir')
    expect(JSON.parse((put[1] as RequestInit).body as string)).toEqual({ compartir: false })
    // Ya contestó: vuelve a la línea con su estado.
    expect(screen.getByText('No compartís tu progreso con tu profe.')).toBeTruthy()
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
    await vaciarPromesas()
    expect(screen.queryByRole('heading')).toBeNull()
  })
  it('si falla después de un aviso, el «Listo» viejo no queda junto al error', async () => {
    render(<CompartirConProfe materiaId={7} />)
    await userEvent.click(await screen.findByRole('button', { name: 'No' }))
    await screen.findByText(/dejaste de compartir/)
    await userEvent.click(screen.getByRole('button', { name: 'Cambiar' }))
    pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => (init?.method === 'PUT' ? { error: 'x' } : { data: { deProgramaCompartido: true, compartir: false } }))
    await userEvent.click(screen.getByRole('button', { name: 'Sí' }))
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo guardar')
    expect(screen.queryByText(/dejaste de compartir/)).toBeNull()
  })

  describe('BR8 · quien ya contestó ve una línea', () => {
    const yaContesto = (compartir: boolean) =>
      pedirJson.mockImplementation(async (_u: string, init?: RequestInit) =>
        init?.method === 'PUT' ? { data: { compartir: JSON.parse(init.body as string).compartir } } : { data: { deProgramaCompartido: true, compartir, respondio: true } },
      )
    it('con sí: una línea con su estado y «Cambiar»; el control completo no se dibuja', async () => {
      yaContesto(true)
      render(<CompartirConProfe materiaId={7} />)
      expect(await screen.findByText('Compartís tu progreso con tu profe.')).toBeTruthy()
      expect(screen.queryByRole('heading', { name: 'Compartir con tu profe' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Sí' })).toBeNull()
      expect(screen.queryByText(/No ve tus respuestas/)).toBeNull()
      expect(screen.getByRole('button', { name: 'Cambiar' }).getAttribute('aria-expanded')).toBe('false')
    })
    it('con no: la línea lo dice igual', async () => {
      yaContesto(false)
      render(<CompartirConProfe materiaId={7} />)
      expect(await screen.findByText('No compartís tu progreso con tu profe.')).toBeTruthy()
    })
    it('«Cambiar» abre el control completo con lo que se comparte, y el foco pasa al título', async () => {
      yaContesto(true)
      render(<CompartirConProfe materiaId={7} />)
      await userEvent.click(await screen.findByRole('button', { name: 'Cambiar' }))
      const titulo = screen.getByRole('heading', { name: 'Compartir con tu profe' })
      await waitFor(() => expect(document.activeElement).toBe(titulo))
      expect(screen.getByText(/No ve tus respuestas/)).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Sí' }).getAttribute('aria-pressed')).toBe('true')
    })
    it('al cambiar vuelve a la línea, con el estado nuevo, y el foco queda en el aviso', async () => {
      yaContesto(true)
      render(<CompartirConProfe materiaId={7} />)
      await userEvent.click(await screen.findByRole('button', { name: 'Cambiar' }))
      await userEvent.click(screen.getByRole('button', { name: 'No' }))
      expect(await screen.findByText('No compartís tu progreso con tu profe.')).toBeTruthy()
      expect(screen.queryByRole('heading', { name: 'Compartir con tu profe' })).toBeNull()
      const aviso = screen.getByRole('status')
      expect(aviso.textContent).toMatch(/dejaste de compartir/)
      await waitFor(() => expect(document.activeElement).toBe(aviso))
    })
    it('«Dejarlo así» cierra sin guardar nada y devuelve el foco a «Cambiar»', async () => {
      yaContesto(true)
      render(<CompartirConProfe materiaId={7} />)
      await userEvent.click(await screen.findByRole('button', { name: 'Cambiar' }))
      await userEvent.click(screen.getByRole('button', { name: 'Dejarlo así' }))
      expect(screen.getByText('Compartís tu progreso con tu profe.')).toBeTruthy()
      expect(screen.queryByRole('heading', { name: 'Compartir con tu profe' })).toBeNull()
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cambiar' }))
      expect(pedirJson.mock.calls.some(([, i]) => (i as RequestInit | undefined)?.method === 'PUT')).toBe(false)
      expect(screen.getByRole('status').textContent).toBe('')
    })
    it('elegir la opción que ya tenía también cierra, sin pedirle nada al servidor', async () => {
      yaContesto(true)
      render(<CompartirConProfe materiaId={7} />)
      await userEvent.click(await screen.findByRole('button', { name: 'Cambiar' }))
      await userEvent.click(screen.getByRole('button', { name: 'Sí' }))
      expect(screen.getByText('Compartís tu progreso con tu profe.')).toBeTruthy()
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cambiar' }))
      expect(pedirJson.mock.calls.some(([, i]) => (i as RequestInit | undefined)?.method === 'PUT')).toBe(false)
    })
    it('«Cambiar» no apunta con aria-controls a algo que no está en el DOM', async () => {
      yaContesto(true)
      render(<CompartirConProfe materiaId={7} />)
      const cambiar = await screen.findByRole('button', { name: 'Cambiar' })
      expect(cambiar.hasAttribute('aria-controls')).toBe(false)
    })
    it('LS213 · «Dejarlo así» va en su propia fila, debajo de Sí y No (no es una tercera opción)', async () => {
      yaContesto(true)
      render(<CompartirConProfe materiaId={7} />)
      await userEvent.click(await screen.findByRole('button', { name: 'Cambiar' }))
      const dejar = screen.getByRole('button', { name: 'Dejarlo así' })
      expect(dejar.closest('[role="group"]')).toBeNull()
      const grupo = screen.getByRole('group', { name: /sí o no/i })
      expect(Boolean(grupo.compareDocumentPosition(dejar) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
    })

    it('quien nunca contestó no ve «Dejarlo así» (no hay línea a la que volver)', async () => {
      pedirJson.mockImplementation(async () => ({ data: { deProgramaCompartido: true, compartir: false, respondio: false } }))
      render(<CompartirConProfe materiaId={7} />)
      await screen.findByRole('heading', { name: 'Compartir con tu profe' })
      expect(screen.queryByRole('button', { name: 'Dejarlo así' })).toBeNull()
    })
    it('si nunca contestó, lo ve completo y sin «Cambiar»', async () => {
      pedirJson.mockImplementation(async () => ({ data: { deProgramaCompartido: true, compartir: false, respondio: false } }))
      render(<CompartirConProfe materiaId={7} />)
      expect(await screen.findByRole('heading', { name: 'Compartir con tu profe' })).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Cambiar' })).toBeNull()
    })
  })
})

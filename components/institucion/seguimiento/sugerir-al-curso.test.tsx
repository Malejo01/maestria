// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const pedirJson = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))

import { SugerirAlCurso } from './sugerir-al-curso'

const UNIDADES = [
  { nombre: 'Unidad 1', temas: [{ id: 't1', nombre: 'Límites' }, { id: 't2', nombre: 'Derivadas' }] },
  { nombre: 'Unidad 2', temas: [{ id: 't3', nombre: 'Integrales' }, { id: 't4', nombre: 'Series' }] },
]
const VIGENTE = { temas: ['Límites', 'Derivadas'], hasta: '2026-12-27T15:00:00.000Z' }

beforeEach(() => pedirJson.mockReset())
afterEach(cleanup)

const montar = (p: Partial<React.ComponentProps<typeof SugerirAlCurso>> = {}) =>
  render(<SugerirAlCurso cursoId={4} unidades={UNIDADES} sugerencia={null} idsActuales={[]} precargados={[]} {...p} />)

describe('SugerirAlCurso (CI3)', () => {
  it('casillas por unidad, contador role=status, y el texto de privacidad', () => {
    montar()
    expect(screen.getByRole('heading', { name: 'Sugerir temas para practicar' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Unidad 1' })).toBeTruthy()
    expect(screen.getAllByRole('checkbox')).toHaveLength(4)
    expect(screen.getByText('Elegiste 0 de 3').getAttribute('role')).toBe('status')
    expect(screen.getByText(/Lo ven todos los del curso en su materia, compartan o no\. No vas a saber quién lo practicó: solo ves lo que ya te comparten\./)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Sugerir al curso' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('hasta 3: con 3 marcadas, las demás se bloquean; al soltar una se vuelven a poder', async () => {
    montar()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Límites' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Derivadas' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Integrales' }))
    expect(screen.getByText('Elegiste 3 de 3')).toBeTruthy()
    expect((screen.getByRole('checkbox', { name: 'Series' }) as HTMLInputElement).disabled).toBe(true)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Integrales' }))
    expect((screen.getByRole('checkbox', { name: 'Series' }) as HTMLInputElement).disabled).toBe(false)
  })

  it('precargado con «Temas para reforzar» y lo dice', () => {
    montar({ precargados: ['t2', 't4'] })
    expect((screen.getByRole('checkbox', { name: 'Derivadas' }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('checkbox', { name: 'Series' }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('checkbox', { name: 'Límites' }) as HTMLInputElement).checked).toBe(false)
    expect(screen.getByText('Elegiste 2 de 3')).toBeTruthy()
    expect(screen.getByText(/Marcamos los temas para reforzar del curso/)).toBeTruthy()
  })

  it('sugerir manda SOLO los ids y muestra «Sugeriste: X · Y (hasta el …)»', async () => {
    pedirJson.mockResolvedValue({ data: { sugerencia: VIGENTE } })
    montar()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Límites' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Derivadas' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sugerir al curso' }))
    expect(pedirJson).toHaveBeenCalledTimes(1)
    expect(pedirJson.mock.calls[0][0]).toBe('/api/teacher/institucion/cursos/4/sugerencia')
    const init = pedirJson.mock.calls[0][1] as RequestInit
    expect(init.method).toBe('PUT')
    expect(JSON.parse(String(init.body))).toEqual({ temas: ['t1', 't2'] })
    expect(await screen.findByText('Sugeriste: Límites · Derivadas (hasta el 27 de diciembre)')).toBeTruthy()
    expect(screen.getByText('Listo: el curso ya ve tu sugerencia.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cambiar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Quitar sugerencia' })).toBeTruthy()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('con una sugerencia vigente: «Cambiar» abre las casillas con lo que había y «Cancelar» vuelve', async () => {
    montar({ sugerencia: VIGENTE, idsActuales: ['t1', 't2'] })
    expect(screen.getByText('Sugeriste: Límites · Derivadas (hasta el 27 de diciembre)')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Cambiar' }))
    expect((screen.getByRole('checkbox', { name: 'Límites' }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText('Elegiste 2 de 3')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByText(/Sugeriste:/)).toBeTruthy()
  })

  it('DE2 · las casillas de tema miden al menos 24 px (axe target-size) y su fila 44 px', () => {
    montar()
    for (const c of screen.getAllByRole('checkbox')) {
      expect(c.className).toContain('size-6')
      expect(c.className).not.toContain('size-5')
      expect(c.closest('label')?.className).toContain('min-h-11')
    }
  })

  describe('DE2 · el foco lo pone el componente (sin el rescate global de lib/foco-al-navegar, que acá no está montado)', () => {
    it('después de guardar, el foco está en «Cambiar»', async () => {
      pedirJson.mockResolvedValue({ data: { sugerencia: VIGENTE } })
      montar()
      await userEvent.click(screen.getByRole('checkbox', { name: 'Límites' }))
      await userEvent.click(screen.getByRole('button', { name: 'Sugerir al curso' }))
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cambiar' })))
    })

    it('después de «Cambiar», el foco está en la primera casilla', async () => {
      montar({ sugerencia: VIGENTE, idsActuales: ['t1', 't2'] })
      await userEvent.click(screen.getByRole('button', { name: 'Cambiar' }))
      await waitFor(() => expect(document.activeElement).toBe(screen.getAllByRole('checkbox')[0]))
    })

    it('después de «Cancelar», el foco está en «Cambiar»', async () => {
      montar({ sugerencia: VIGENTE, idsActuales: ['t1', 't2'] })
      await userEvent.click(screen.getByRole('button', { name: 'Cambiar' }))
      await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cambiar' })))
    })
  })

  it('«Quitar» la saca en el momento y vuelve a las casillas', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true } })
    montar({ sugerencia: VIGENTE, idsActuales: ['t1', 't2'] })
    await userEvent.click(screen.getByRole('button', { name: 'Quitar sugerencia' }))
    expect((pedirJson.mock.calls[0][1] as RequestInit).method).toBe('DELETE')
    expect(await screen.findByText('Quitaste la sugerencia.')).toBeTruthy()
    expect(screen.queryByText(/Sugeriste:/)).toBeNull()
    expect(screen.getAllByRole('checkbox')).toHaveLength(4)
  })

  describe('CJ4 · Deshacer', () => {
    const quitarPrimero = async () => {
      pedirJson.mockResolvedValueOnce({ data: { ok: true } })
      montar({ sugerencia: VIGENTE, idsActuales: ['t1', 't2'] })
      await userEvent.click(screen.getByRole('button', { name: 'Quitar sugerencia' }))
      return screen.findByRole('button', { name: /^Deshacer/ })
    }

    it('tras quitar aparece «Deshacer» (44 px, con el foco) y el PUT lleva los ids exactos con la fecha nueva', async () => {
      const deshacer = await quitarPrimero()
      await waitFor(() => expect(document.activeElement).toBe(deshacer))
      expect(deshacer.className).toContain('min-h-11')
      pedirJson.mockResolvedValueOnce({ data: { sugerencia: { temas: ['Límites', 'Derivadas'], hasta: '2027-01-05T15:00:00.000Z' } } })
      await userEvent.click(deshacer)
      const init = pedirJson.mock.calls[1][1] as RequestInit
      expect(init.method).toBe('PUT')
      expect(JSON.parse(String(init.body))).toEqual({ temas: ['t1', 't2'] })
      expect(await screen.findByText('Sugeriste: Límites · Derivadas (hasta el 5 de enero)')).toBeTruthy()
      expect(screen.queryByRole('button', { name: /^Deshacer/ })).toBeNull()
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cambiar' })))
    })

    it('desaparece al tocar una casilla', async () => {
      await quitarPrimero()
      await userEvent.click(screen.getByRole('checkbox', { name: 'Series' }))
      expect(screen.queryByRole('button', { name: /^Deshacer/ })).toBeNull()
    })

    it('desaparece al sugerir otra cosa', async () => {
      await quitarPrimero()
      pedirJson.mockResolvedValueOnce({ data: { sugerencia: { temas: ['Series'], hasta: '2027-01-05T15:00:00.000Z' } } })
      await userEvent.click(screen.getByRole('checkbox', { name: 'Series' }))
      await userEvent.click(screen.getByRole('button', { name: 'Sugerir al curso' }))
      await screen.findByText(/Sugeriste: Series/)
      expect(screen.queryByRole('button', { name: /^Deshacer/ })).toBeNull()
    })

    it('si falla, lo dice en role=alert y el botón sigue', async () => {
      const deshacer = await quitarPrimero()
      pedirJson.mockResolvedValueOnce({ error: 'x' })
      await userEvent.click(deshacer)
      expect((await screen.findByRole('alert')).textContent).toBe('No pudimos volver a sugerirlo. Probá de nuevo.')
      expect(screen.getByRole('button', { name: /^Deshacer/ })).toBeTruthy()
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Deshacer/ })))
    })

    it('CJ7a · el bloque va antes del formulario, con el estado y el botón juntos, y la nota describe el botón', async () => {
      const deshacer = await quitarPrimero()
      const bloque = document.querySelector('[data-deshacer]') as HTMLElement
      expect(bloque.contains(deshacer)).toBe(true)
      expect(bloque.textContent).toContain('Quitaste la sugerencia.')
      expect(bloque.className).toContain('scroll-mb-24')
      expect(bloque.compareDocumentPosition(screen.getAllByRole('checkbox')[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      const nota = document.getElementById(deshacer.getAttribute('aria-describedby')!)
      expect(nota?.textContent).toContain('7 días')
    })
  })

  it('si falla al guardar o al quitar, lo dice y no cambia nada', async () => {
    pedirJson.mockResolvedValue({ error: 'x' })
    montar()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Series' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sugerir al curso' }))
    expect((await screen.findByRole('alert')).textContent).toBe('No pudimos guardar la sugerencia. Probá de nuevo.')
    expect(screen.queryByText(/Sugeriste:/)).toBeNull()
    cleanup()
    montar({ sugerencia: VIGENTE, idsActuales: ['t1'] })
    await userEvent.click(screen.getByRole('button', { name: 'Quitar sugerencia' }))
    expect((await screen.findByRole('alert')).textContent).toBe('No pudimos quitar la sugerencia. Probá de nuevo.')
    expect(screen.getByText(/Sugeriste:/)).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Quitar sugerencia' })))
  })

  it('CM6c · si se pliega mientras guarda y falla, el error queda a la vista y fuera del <details>', async () => {
    let fallar: (v: unknown) => void = () => {}
    pedirJson.mockReturnValue(new Promise((r) => { fallar = r }))
    const { container } = montar({ precargados: ['t2'] })
    await userEvent.click(screen.getByRole('button', { name: 'Sugerir al curso' }))
    const detalles = container.querySelector('details') as HTMLDetailsElement
    detalles.open = false
    detalles.dispatchEvent(new Event('toggle'))
    fallar({ error: 'x' })
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toBe('No pudimos guardar la sugerencia. Probá de nuevo.')
    expect(detalles.contains(alerta)).toBe(false)
    expect(detalles.open).toBe(true)
  })

  it('un programa sin temas lo dice', () => {
    montar({ unidades: [{ nombre: 'U', temas: [] }] })
    expect(screen.getByText('El programa de este curso no tiene temas para sugerir.')).toBeTruthy()
    expect(within(document.body).queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('no nombra a nadie ni cuenta alumnas', () => {
    const { container } = montar({ sugerencia: VIGENTE, idsActuales: ['t1'] })
    expect(container.textContent).not.toMatch(/\d+ (alumn|comparten|practicaron|lo ven)/i)
  })

  it('CI6d · el título usa el mismo estilo que «El curso por unidad» (cuerpo-l, negrita)', () => {
    montar()
    const h = screen.getByRole('heading', { name: 'Sugerir temas para practicar' })
    expect(h.className).toContain('cuerpo-l')
    expect(h.className).toContain('font-bold')
    expect(h.className).not.toContain('titulo-s')
  })

  describe('CO2 · la sugerencia que venció', () => {
    const VENCIDA = { temas: ['Límites', 'Derivadas'], ids: ['t1', 't2'], vencioEl: '2026-12-13T15:00:00.000Z' }
    const LINEA = 'Tu última sugerencia (Límites · Derivadas) venció el 13 de diciembre.'

    it('CO6b · vencida sin temas vigentes: línea fija bajo el título; sin eso, no está', () => {
      montar({ vencidaSinTemas: true })
      expect(screen.getByText('Tu sugerencia anterior venció y ya no quedan esos temas en el programa.')).toBeTruthy()
      cleanup()
      montar()
      expect(screen.queryByText(/ya no quedan esos temas/)).toBeNull()
    })

    it('CO6b · «Elegir otros temas» se ve como acción: subrayado y 44 px', () => {
      montar({ vencida: VENCIDA })
      const b = screen.getByRole('button', { name: 'Elegir otros temas' })
      expect(b.className).toMatch(/underline-offset-4/)
      expect(b.className).toMatch(/\bunderline\b/)
      expect(b.className).toMatch(/min-h-11/)
    })

    it('abre desplegado, dice qué venció y ofrece los dos botones, sin casillas', () => {
      const { container } = montar({ vencida: VENCIDA })
      expect((container.querySelector('details') as HTMLDetailsElement).open).toBe(true)
      expect(screen.getByText(LINEA)).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Sugerir de nuevo' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Elegir otros temas' })).toBeTruthy()
      expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    })

    it('«Sugerir de nuevo» manda esos ids y pasa a la vista de la vigente', async () => {
      pedirJson.mockResolvedValue({ data: { sugerencia: VIGENTE } })
      montar({ vencida: VENCIDA })
      await userEvent.click(screen.getByRole('button', { name: 'Sugerir de nuevo' }))
      expect(pedirJson.mock.calls[0][0]).toBe('/api/teacher/institucion/cursos/4/sugerencia')
      const init = pedirJson.mock.calls[0][1] as RequestInit
      expect(init.method).toBe('PUT')
      expect(JSON.parse(String(init.body))).toEqual({ temas: ['t1', 't2'] })
      expect(await screen.findByText('Sugeriste: Límites · Derivadas (hasta el 27 de diciembre)')).toBeTruthy()
      expect(screen.getByText('Listo: el curso ya ve tu sugerencia.')).toBeTruthy()
      expect(screen.queryByText(LINEA)).toBeNull()
      await userEvent.click(screen.getByRole('button', { name: 'Cambiar' }))
      expect((screen.getByRole('checkbox', { name: 'Límites' }) as HTMLInputElement).checked).toBe(true)
    })

    it('«Elegir otros temas» abre las casillas, precargadas con «Temas para reforzar» si los hay', async () => {
      montar({ vencida: VENCIDA, precargados: ['t4'] })
      await userEvent.click(screen.getByRole('button', { name: 'Elegir otros temas' }))
      expect(screen.getAllByRole('checkbox')).toHaveLength(4)
      expect((screen.getByRole('checkbox', { name: 'Series' }) as HTMLInputElement).checked).toBe(true)
      expect(screen.queryByText(LINEA)).toBeNull()
    })

    it('CO2 · «Elegir otros temas» manda el foco a la primera casilla', async () => {
      montar({ vencida: VENCIDA })
      await userEvent.click(screen.getByRole('button', { name: 'Elegir otros temas' }))
      await waitFor(() => expect(document.activeElement).toBe(screen.getAllByRole('checkbox')[0]))
    })

    it('CO2 · sin casillas (programa sin temas), el foco va al encabezado', async () => {
      montar({ vencida: VENCIDA, unidades: [] })
      await userEvent.click(screen.getByRole('button', { name: 'Elegir otros temas' }))
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 3 })))
    })

    it('si falla, el error queda fuera del plegado y el foco vuelve al botón', async () => {
      pedirJson.mockResolvedValue({ error: 'x' })
      const { container } = montar({ vencida: VENCIDA })
      await userEvent.click(screen.getByRole('button', { name: 'Sugerir de nuevo' }))
      const alerta = await screen.findByRole('alert')
      expect(alerta.textContent).toBe('No pudimos guardar la sugerencia. Probá de nuevo.')
      expect((container.querySelector('details') as HTMLDetailsElement).contains(alerta)).toBe(false)
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Sugerir de nuevo' })))
      expect(screen.getByText(LINEA)).toBeTruthy()
    })

    it('con vigente, la vencida no se muestra; sin ninguna, todo como antes (plegado)', () => {
      const a = montar({ sugerencia: VIGENTE, idsActuales: ['t1', 't2'], vencida: VENCIDA })
      expect(screen.queryByText(LINEA)).toBeNull()
      expect(screen.getByText(/Sugeriste:/)).toBeTruthy()
      a.unmount()
      const { container } = montar()
      expect((container.querySelector('details') as HTMLDetailsElement).open).toBe(false)
      expect(screen.queryByText(/venció/)).toBeNull()
    })

    it('«Quitar» después de volver a sugerir no hace reaparecer la vencida', async () => {
      pedirJson.mockResolvedValueOnce({ data: { sugerencia: VIGENTE } }).mockResolvedValueOnce({ data: { ok: true } })
      montar({ vencida: VENCIDA })
      await userEvent.click(screen.getByRole('button', { name: 'Sugerir de nuevo' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Quitar sugerencia' }))
      expect(await screen.findByText('Quitaste la sugerencia.')).toBeTruthy()
      expect(screen.queryByText(LINEA)).toBeNull()
    })

    it('no nombra a nadie ni cuenta alumnas', () => {
      const { container } = montar({ vencida: VENCIDA })
      expect(container.textContent).not.toMatch(/\d+ (alumn|comparten|practicaron|lo ven)/i)
    })
  })
})

describe('L13.2 · armar con los temas sugeridos', () => {
  const nombre = 'Armar una tarea con los temas sugeridos: Análisis I'

  it('con permiso y sugerencia vigente: el botón, con su nota como descripción', () => {
    montar({ sugerencia: VIGENTE, idsActuales: ['t1', 't2'], armar: { curso: 'Análisis I' } })
    const boton = screen.getByRole('button', { name: nombre })
    expect(boton.closest('[data-sugerencia-vigente]')).toBeTruthy()
    expect(boton.textContent).toBe('Armar una tarea con los temas sugeridos')
    // L28: además de su nota, el botón lleva la de que no les llega sola.
    expect(boton.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)?.textContent)).toEqual(['La tarea empieza con los temas que sugeriste.', 'No les llega sola a los alumnos del curso.'])
  })

  it('sin permiso, o sin sugerencia vigente, no hay botón', () => {
    montar({ sugerencia: VIGENTE, idsActuales: ['t1', 't2'] })
    expect(screen.queryByRole('button', { name: nombre })).toBeNull()
    cleanup()
    montar({ armar: { curso: 'Análisis I' } })
    expect(screen.queryByRole('button', { name: nombre })).toBeNull()
  })

  it('manda los temas de la sugerencia: prepara la materia y va a Armar', async () => {
    pedirJson.mockResolvedValue({ data: { materiaId: 9 } })
    montar({ sugerencia: VIGENTE, idsActuales: ['t1', 't2'], armar: { curso: 'Análisis I' } })
    await userEvent.click(screen.getByRole('button', { name: nombre }))
    expect(pedirJson).toHaveBeenCalledWith('/api/teacher/institucion/cursos/4/materia', { method: 'POST' })
  })
})

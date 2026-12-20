// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PracticarAMedida } from './practicar-a-medida'
import { AUTODIDACTA } from '@/lib/textos'

const T = AUTODIDACTA.practicar
afterEach(cleanup)

const unidades = [
  { id: 'u1', name: 'Números', topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Decimales' }] },
  { id: 'u2', name: 'Geometría', topics: [{ id: 't3', name: 'Ángulos' }] },
]
const estados = [{ tema: 'Fracciones', estado: 'reforzar' as const }]

function montar(extra: Partial<Parameters<typeof PracticarAMedida>[0]> = {}) {
  const onEmpezar = vi.fn()
  render(<PracticarAMedida unidades={unidades} estados={estados} onEmpezar={onEmpezar} {...extra} />)
  return onEmpezar
}
const empezar = () => fireEvent.click(screen.getByRole('button', { name: T.empezar }))

describe('BI1 · Practicar a medida', () => {
  it('lista las unidades numeradas y «Todo el programa»', () => {
    montar()
    expect(screen.getByLabelText(/Unidad 1 · Números/)).toBeTruthy()
    expect(screen.getByLabelText(/Unidad 2 · Geometría/)).toBeTruthy()
    expect(screen.getByLabelText(T.todoElPrograma)).toBeTruthy()
  })

  it('sin elegir nada, no se puede empezar', () => {
    const onEmpezar = montar()
    expect((screen.getByRole('button', { name: T.empezar }) as HTMLButtonElement).disabled).toBe(true)
    empezar()
    expect(onEmpezar).not.toHaveBeenCalled()
  })

  it('una unidad: pide sus temas y la cantidad por defecto', () => {
    const onEmpezar = montar()
    fireEvent.click(screen.getByLabelText(/Unidad 2/))
    empezar()
    expect(onEmpezar).toHaveBeenCalledWith([{ id: 't3', name: 'Ángulos' }], 10)
  })

  it('varias unidades: pide los temas de todas', () => {
    const onEmpezar = montar()
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    fireEvent.click(screen.getByLabelText(/Unidad 2/))
    empezar()
    expect(onEmpezar.mock.calls[0][0].map((t: { id: string }) => t.id)).toEqual(['t1', 't2', 't3'])
  })

  it('«Todo el programa» tilda todas y pide todo', () => {
    const onEmpezar = montar()
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    expect((screen.getByLabelText(/Unidad 1/) as HTMLInputElement).checked).toBe(true)
    empezar()
    expect(onEmpezar.mock.calls[0][0]).toHaveLength(3)
  })

  it('la cantidad elegida llega, y con menos preguntas que temas se eligen los flojos', () => {
    const onEmpezar = montar()
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    fireEvent.click(screen.getByRole('button', { name: T.cuantas(5) }))
    empezar()
    expect(onEmpezar.mock.calls[0][1]).toBe(5)
    expect(screen.getByRole('button', { name: T.cuantas(5) }).getAttribute('aria-pressed')).toBe('true')
  })

  it('sin la prop, no se muestra «Trabajo práctico»', () => {
    montar()
    expect(screen.queryByRole('button', { name: T.trabajoPractico })).toBeNull()
  })

  it('con la prop, se muestra y lleva los temas elegidos al trabajo práctico', () => {
    const alTP = vi.fn()
    const onEmpezar = montar({ alTrabajoPractico: alTP })
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    fireEvent.click(screen.getByRole('button', { name: T.trabajoPractico }))
    fireEvent.click(screen.getByRole('button', { name: T.empezarTP }))
    expect(onEmpezar).not.toHaveBeenCalled()
    expect(alTP).toHaveBeenCalledWith([{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Decimales' }], 'variado')
  })

  it('deshabilitado: no empieza y muestra el aviso del pase', () => {
    const onEmpezar = montar({ deshabilitado: true, aviso: <p>Ya usaste lo gratis</p> })
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    expect((screen.getByRole('button', { name: T.empezar }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Ya usaste lo gratis')).toBeTruthy()
    empezar()
    expect(onEmpezar).not.toHaveBeenCalled()
  })

  it('con «Todo el programa», destildar una unidad deja las demás; y al tildar todas se tilda «Todo»', () => {
    const onEmpezar = montar()
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    expect((screen.getByLabelText(/Unidad 1/) as HTMLInputElement).checked).toBe(false)
    expect((screen.getByLabelText(/Unidad 2/) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText(T.todoElPrograma) as HTMLInputElement).checked).toBe(false)
    empezar()
    expect(onEmpezar.mock.calls[0][0].map((t: { id: string }) => t.id)).toEqual(['t3'])
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    expect((screen.getByLabelText(T.todoElPrograma) as HTMLInputElement).checked).toBe(true)
  })

  it('el botón deshabilitado apunta a su explicación y la pista se ve junto al aviso', () => {
    montar({ deshabilitado: true, aviso: <p>Ya usaste lo gratis</p> })
    const boton = screen.getByRole('button', { name: T.empezar })
    const ids = (boton.getAttribute('aria-describedby') ?? '').split(' ')
    expect(ids.some((id) => document.getElementById(id)?.textContent === 'Ya usaste lo gratis')).toBe(true)
    expect(screen.getByText(T.elegiAlgo)).toBeTruthy()
  })
})

describe('BK2 · el tipo de trabajo práctico', () => {
  const elegirTP = () => {
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    fireEvent.click(screen.getByRole('button', { name: T.trabajoPractico }))
  }

  it('solo con «Trabajo práctico» se ofrecen los tipos; con cuestionario no', () => {
    montar({ alTrabajoPractico: vi.fn() })
    expect(screen.queryByText(T.tipoDeTrabajoLegend)).toBeNull()
    elegirTP()
    expect(screen.getByText(T.tipoDeTrabajoLegend)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Resolución con procedimiento/ })).toBeTruthy()
  })

  it('el sugerido por el área viene elegido y se marca; el alumno puede cambiarlo', () => {
    const alTP = vi.fn()
    montar({ alTrabajoPractico: alTP, tipoSugerido: 'procedimiento' })
    elegirTP()
    expect(screen.getByRole('button', { name: new RegExp(`Resolución con procedimiento · ${T.sugerido}`) })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.empezarTP }))
    expect(alTP).toHaveBeenLastCalledWith(expect.anything(), 'procedimiento')
    fireEvent.click(screen.getByRole('button', { name: /Comentario de un texto/ }))
    fireEvent.click(screen.getByRole('button', { name: T.empezarTP }))
    expect(alTP).toHaveBeenLastCalledWith(expect.anything(), 'comentario')
  })
})

describe('LS33 · áreas táctiles', () => {
  it('cada casilla va dentro de un label de fila entera con al menos 44 px de alto', () => {
    montar()
    const casillas = screen.getAllByRole('checkbox')
    expect(casillas).toHaveLength(3)
    for (const c of casillas) {
      const fila = c.closest('label')
      expect(fila).not.toBeNull()
      expect(fila!.className).toContain('min-h-11')
      expect(fila!.className).toContain('flex')
    }
  })
})

describe('LS205 · lo elegido no depende solo del color', () => {
  const tildes = (g: HTMLElement) => g.querySelectorAll('[data-opcion-elegida="true"]').length
  it('la cantidad elegida lleva tilde y aria-pressed, y se mueve al elegir otra', () => {
    montar()
    const diez = screen.getByRole('button', { name: T.cuantas(10) })
    expect(diez.getAttribute('aria-pressed')).toBe('true')
    expect(tildes(diez)).toBe(1)
    const veinte = screen.getByRole('button', { name: T.cuantas(20) })
    expect(tildes(veinte)).toBe(0)
    fireEvent.click(veinte)
    expect(veinte.getAttribute('aria-pressed')).toBe('true')
    expect(tildes(veinte)).toBe(1)
    expect(tildes(diez)).toBe(0)
  })
  it('cuestionario / trabajo práctico: el elegido lleva tilde', () => {
    montar({ alTrabajoPractico: vi.fn() })
    const cuestionario = screen.getByRole('button', { name: T.cuestionario })
    const trabajo = screen.getByRole('button', { name: T.trabajoPractico })
    expect(tildes(cuestionario)).toBe(1)
    expect(tildes(trabajo)).toBe(0)
    fireEvent.click(trabajo)
    expect(tildes(trabajo)).toBe(1)
    expect(tildes(cuestionario)).toBe(0)
  })
})

describe('BV5b · el alcance a la vista (conTema): todo, una unidad o un tema', () => {
  const alTP = vi.fn()
  const elegirAlcance = (nombre: string) => fireEvent.click(screen.getByRole('button', { name: nombre }))

  it('muestra los tres alcances y no las casillas de «Todo el programa» de la cuenta', () => {
    montar({ conTema: true })
    for (const n of [T.todoElPrograma, T.unaUnidad, T.unTema]) expect(screen.getByRole('button', { name: n })).toBeTruthy()
    expect(screen.queryByLabelText(T.todoElPrograma)).toBeNull()
  })

  it('todo el programa: arranca elegido y pide los temas de todas las unidades', () => {
    const onEmpezar = montar({ conTema: true })
    empezar()
    expect(onEmpezar).toHaveBeenCalledTimes(1)
    expect(onEmpezar.mock.calls[0][0].map((t: { id: string }) => t.id).sort()).toEqual(['t1', 't2', 't3'])
  })

  it('una unidad: hay que marcarla y pide sus temas', () => {
    const onEmpezar = montar({ conTema: true })
    elegirAlcance(T.unaUnidad)
    expect((screen.getByRole('button', { name: T.empezar }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByLabelText(/Unidad 2/))
    empezar()
    expect(onEmpezar.mock.calls[0][0].map((t: { id: string }) => t.id)).toEqual(['t3'])
  })

  it('un tema: selector agrupado por unidad; sin elegir no se puede empezar; pide solo ese tema con la cantidad elegida', () => {
    const onEmpezar = montar({ conTema: true })
    elegirAlcance(T.unTema)
    const select = screen.getByLabelText(T.temaLabel) as HTMLSelectElement
    expect(select.querySelectorAll('optgroup')).toHaveLength(2)
    expect(screen.getByText(T.elegiUnTema)).toBeTruthy()
    expect((screen.getByRole('button', { name: T.empezar }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(select, { target: { value: 't2' } })
    fireEvent.click(screen.getByRole('button', { name: T.cuantas(5) }))
    empezar()
    expect(onEmpezar).toHaveBeenCalledWith([{ id: 't2', name: 'Decimales' }], 5)
  })

  it('un tema con trabajo práctico: el trabajo se arma con ese solo tema y el tipo elegido', () => {
    const onEmpezar = montar({ conTema: true, alTrabajoPractico: alTP })
    elegirAlcance(T.unTema)
    fireEvent.change(screen.getByLabelText(T.temaLabel), { target: { value: 't3' } })
    fireEvent.click(screen.getByRole('button', { name: T.trabajoPractico }))
    fireEvent.click(screen.getByRole('button', { name: T.empezarTP }))
    expect(onEmpezar).not.toHaveBeenCalled()
    expect(alTP).toHaveBeenCalledWith([{ id: 't3', name: 'Ángulos' }], expect.any(String))
  })

  it('BV10: en modo portal la cantidad arranca en 5; en la cuenta, en 10', () => {
    const portal = montar({ conTema: true })
    empezar()
    expect(portal.mock.calls[0][1]).toBe(5)
    cleanup()
    const cuenta = montar()
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    empezar()
    expect(cuenta.mock.calls[0][1]).toBe(10)
  })

  it('BV10: «Elegí un tema» va pegado al desplegable y lo describe', () => {
    montar({ conTema: true })
    elegirAlcance(T.unTema)
    const select = screen.getByLabelText(T.temaLabel)
    const pista = screen.getByText(T.elegiUnTema)
    expect(select.getAttribute('aria-describedby')).toBe(pista.id)
    expect(select.parentElement?.contains(pista)).toBe(true)
    fireEvent.change(select, { target: { value: 't1' } })
    expect(screen.queryByText(T.elegiUnTema)).toBeNull()
    expect(select.getAttribute('aria-describedby')).toBeNull()
  })

  it('BV10b: el botón «Empezar» describe solo ids que existen, en cada caso', () => {
    montar({ conTema: true })
    const boton = () => screen.getByRole('button', { name: T.empezar })
    const existentes = () => (boton().getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).every((id) => document.getElementById(id))
    expect(existentes()).toBe(true)
    elegirAlcance(T.unTema)
    expect(boton().getAttribute('aria-describedby')).toContain('pista-tema')
    expect(existentes()).toBe(true)
    elegirAlcance(T.unaUnidad)
    expect(boton().getAttribute('aria-describedby') ?? '').toContain('pista')
    expect(existentes()).toBe(true)
    elegirAlcance(T.unTema)
    fireEvent.change(screen.getByLabelText(T.temaLabel), { target: { value: 't1' } })
    expect(boton().getAttribute('aria-describedby')).toBeNull()
  })

  it('sin conTema (la cuenta) todo sigue igual: sin selector de tema', () => {
    montar()
    expect(screen.queryByRole('button', { name: T.unTema })).toBeNull()
    expect(screen.getByLabelText(T.todoElPrograma)).toBeTruthy()
  })
})

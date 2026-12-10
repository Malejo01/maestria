// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))

import { MensajeDeProgreso, ProgresoTrasPractica } from './mensaje-de-progreso'
import { destinoDelPaso, guardarFoto, mensajeDeProgreso, type FotoDeNiveles } from '@/lib/autodidacta-progreso'

afterEach(cleanup)

const antes: FotoDeNiveles = { Fracciones: 'flojo', Ecuaciones: 'regular', Geometría: 'bien' }
const dibujar = (despues: FotoDeNiveles, o: { antes?: FotoDeNiveles | null; dias?: number | null } = {}) => {
  const alElegir = vi.fn()
  const m = mensajeDeProgreso({ antes: o.antes === undefined ? antes : o.antes, resultadosAntes: o.antes === null ? 0 : 2, despues, diasAlExamen: o.dias ?? null })
  const r = render(<MensajeDeProgreso mensaje={m} alElegir={alElegir} />)
  return { ...r, alElegir }
}

describe('BK4 · MensajeDeProgreso', () => {
  it('subió: lo dice, dice lo que sigue costando y ofrece practicar ese tema (un solo botón)', () => {
    const { container, alElegir } = dibujar({ ...antes, Ecuaciones: 'bien', Fracciones: 'flojo' })
    expect(container.textContent).toContain('Ecuaciones subió a Bien.')
    expect(container.textContent).toContain('Lo que más te cuesta todavía: Fracciones.')
    expect(screen.getAllByRole('button')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Practicar Fracciones' }))
    expect(alElegir).toHaveBeenCalledWith({ tipo: 'practicar', tema: 'Fracciones' })
  })

  it('BK5a: su botón es secundario (en la pantalla ya hay un primario: «Volver a mi plan»)', () => {
    dibujar({ ...antes })
    expect(screen.getByRole('button').className).not.toContain('bg-primary')
  })

  it('igual: no dice que subió nada', () => {
    const { container } = dibujar({ ...antes })
    expect(container.textContent).toContain('Todavía no se movió ningún tema')
    expect(container.textContent).not.toMatch(/subió/)
  })

  it('bajó: no dice que subió y consuela sin dramatizar', () => {
    const { container } = dibujar({ ...antes, Geometría: 'regular' })
    expect(container.textContent).toContain('Geometría bajó un nivel')
    expect(container.textContent).not.toMatch(/subió/)
  })

  it('primera práctica: no compara', () => {
    const { container } = dibujar(antes, { antes: null })
    expect(container.textContent).toContain('primera práctica')
    expect(container.textContent).not.toMatch(/subió|bajó/)
  })

  it('sin temas flojos: lo dice y vuelve al plan', () => {
    const { container, alElegir } = dibujar({ Fracciones: 'regular', Ecuaciones: 'regular', Geometría: 'bien' })
    expect(container.textContent).toContain('Ningún tema aparece como flojo por ahora.')
    fireEvent.click(screen.getByRole('button', { name: 'Volver a mi plan' }))
    expect(alElegir).toHaveBeenCalledWith({ tipo: 'plan' })
  })

  it('con el examen a 7 días o menos el botón es el simulacro', () => {
    dibujar(antes, { dias: 5 })
    expect(screen.getByRole('button', { name: 'Hacer el simulacro' })).toBeTruthy()
    expect(screen.getByText(/Falta poco para tu examen/)).toBeTruthy()
  })

  it('nunca muestra racha, porcentaje ni nota', () => {
    for (const despues of [antes, { ...antes, Ecuaciones: 'bien' as const }, { ...antes, Geometría: 'regular' as const }]) {
      const { container } = dibujar(despues)
      expect(container.textContent).not.toMatch(/%|\/\s*10|racha|nota|Aprobad|Desaprobad/i)
      cleanup()
    }
  })

  it('muchos temas flojos: nombra tres y cuenta el resto', () => {
    const { container } = dibujar({ A: 'flojo', B: 'flojo', C: 'flojo', D: 'flojo', E: 'flojo' }, { antes: { A: 'flojo', B: 'flojo', C: 'flojo', D: 'flojo', E: 'regular' } })
    expect(container.textContent).toContain('A, B, C y 2 temas más.')
  })
})

describe('BK4 · destinoDelPaso', () => {
  it('lleva al tema, al simulacro o al plan', () => {
    expect(destinoDelPaso(7, { tipo: 'practicar', tema: 'Ecuaciones de 2º grado' })).toBe('/autodidacta/7?practicar=Ecuaciones%20de%202%C2%BA%20grado')
    expect(destinoDelPaso(7, { tipo: 'simulacro' })).toBe('/autodidacta/7#simulacro')
    expect(destinoDelPaso(7, { tipo: 'plan' })).toBe('/autodidacta/7')
  })
})

describe('BK4 · ProgresoTrasPractica', () => {
  const materia = (resultados: number, estados: { tema: string; estado: 'sabido' | 'reforzar' | 'sin_datos'; correctas: number; total: number }[], fechaExamen: string | null = null) => ({
    data: { id: 7, resultados, estados, fechaExamen },
  })
  beforeEach(() => {
    pedirJson.mockReset()
    window.sessionStorage.clear()
  })

  it('con foto y un resultado nuevo, muestra lo que subió', async () => {
    guardarFoto(window.sessionStorage, 7, { niveles: { Fracciones: 'flojo' }, resultados: 1 })
    pedirJson.mockResolvedValueOnce(materia(2, [{ tema: 'Fracciones', estado: 'sabido', correctas: 4, total: 5 }]))
    const irA = vi.fn()
    render(<ProgresoTrasPractica materiaId={7} irA={irA} />)
    expect(await screen.findByText('Fracciones subió a Bien.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Volver a mi plan' }))
    expect(irA).toHaveBeenCalledWith('/autodidacta/7')
  })

  it('espera a que el resultado esté guardado: con la promesa en null o pendiente no lee la materia', async () => {
    guardarFoto(window.sessionStorage, 7, { niveles: { Fracciones: 'flojo' }, resultados: 1 })
    pedirJson.mockResolvedValue(materia(2, [{ tema: 'Fracciones', estado: 'sabido', correctas: 4, total: 5 }]))
    const { rerender } = render(<ProgresoTrasPractica materiaId={7} esperar={null} irA={vi.fn()} />)
    await Promise.resolve()
    expect(pedirJson).not.toHaveBeenCalled()
    let soltar: () => void = () => {}
    const guardado = new Promise<void>((r) => (soltar = r))
    rerender(<ProgresoTrasPractica materiaId={7} esperar={guardado} irA={vi.fn()} />)
    await Promise.resolve()
    expect(pedirJson).not.toHaveBeenCalled()
    soltar()
    await waitFor(() => expect(pedirJson).toHaveBeenCalledTimes(1))
    expect(await screen.findByText('Fracciones subió a Bien.')).toBeTruthy()
  })

  it('la región de estado está siempre montada, aun sin mensaje', () => {
    const { container } = render(<ProgresoTrasPractica materiaId={7} esperar={null} irA={vi.fn()} />)
    const region = container.querySelector('[role="status"]')
    expect(region?.getAttribute('aria-live')).toBe('polite')
  })

  it('sin un resultado nuevo (no se guardó) no muestra nada', async () => {
    guardarFoto(window.sessionStorage, 7, { niveles: { Fracciones: 'flojo' }, resultados: 2 })
    pedirJson.mockResolvedValueOnce(materia(2, [{ tema: 'Fracciones', estado: 'reforzar', correctas: 1, total: 4 }]))
    const { container } = render(<ProgresoTrasPractica materiaId={7} irA={vi.fn()} />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalled())
    expect(container.querySelector('[data-mensaje-de-progreso]')).toBeNull()
  })

  it('sin foto no muestra nada, y si la materia no carga tampoco', async () => {
    pedirJson.mockResolvedValueOnce(materia(3, []))
    const a = render(<ProgresoTrasPractica materiaId={7} irA={vi.fn()} />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalledTimes(1))
    expect(a.container.querySelector('[data-mensaje-de-progreso]')).toBeNull()
    cleanup()
    guardarFoto(window.sessionStorage, 7, { niveles: { Fracciones: 'flojo' }, resultados: 1 })
    pedirJson.mockResolvedValueOnce({ error: 'HTTP 500' })
    const b = render(<ProgresoTrasPractica materiaId={7} irA={vi.fn()} />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalledTimes(2))
    expect(b.container.querySelector('[data-mensaje-de-progreso]')).toBeNull()
  })

  it('con el examen en 3 días, el botón es el simulacro', async () => {
    guardarFoto(window.sessionStorage, 7, { niveles: { Fracciones: 'flojo' }, resultados: 1 })
    const en3 = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10)
    pedirJson.mockResolvedValueOnce(materia(2, [{ tema: 'Fracciones', estado: 'reforzar', correctas: 1, total: 4 }], en3))
    render(<ProgresoTrasPractica materiaId={7} irA={vi.fn()} />)
    expect(await screen.findByRole('button', { name: 'Hacer el simulacro' })).toBeTruthy()
  })
})

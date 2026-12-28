// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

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
    expect(container.textContent).toContain('Lo que más te cuesta todavía:')
    expect(container.querySelector('[data-sigue-costando] li')?.textContent).toBe('Fracciones')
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
    expect(container.textContent).toContain('Ningún tema aparece como «A reforzar» por ahora.')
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
    expect(container.textContent).toContain('y 2 temas más')
  })
})

describe('BK5b · mensajes sin mentir', () => {
  const est = (tema: string, estado: 'sabido' | 'reforzar' | 'sin_datos', correctas: number, total: number) => ({ tema, estado, correctas, total })

  it('(c) lo que cuesta sale como lista de hasta 3 viñetas más «y N temas más»', () => {
    const temas = ['A', 'B', 'C', 'D', 'E']
    const m = mensajeDeProgreso({ antes: { A: 'flojo' }, resultadosAntes: 2, despues: Object.fromEntries(temas.map((t) => [t, 'flojo' as const])), diasAlExamen: null })
    const { container } = render(<MensajeDeProgreso mensaje={m} alElegir={() => {}} />)
    const lista = container.querySelector('[data-sigue-costando] ul')!
    expect(Array.from(lista.querySelectorAll('li')).map((l) => l.textContent)).toEqual(['A', 'B', 'C', 'y 2 temas más'])
    expect(container.querySelector('[data-sigue-costando]')!.textContent).toContain('Lo que más te cuesta todavía:')
  })

  it('(c) con tres o menos no hay «y N más»', () => {
    const m = mensajeDeProgreso({ antes: { A: 'flojo' }, resultadosAntes: 2, despues: { A: 'flojo', B: 'flojo' }, diasAlExamen: null })
    const { container } = render(<MensajeDeProgreso mensaje={m} alElegir={() => {}} />)
    expect(container.querySelectorAll('[data-sigue-costando] li')).toHaveLength(2)
  })

  it('(b) con seis temas que subieron: tres líneas y «y 3 temas más subieron de nivel»', () => {
    const temas = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6']
    const antesSD = Object.fromEntries(temas.map((t) => [t, 'sin_datos' as const]))
    const despues = Object.fromEntries(temas.map((t) => [t, 'regular' as const]))
    const estados = temas.map((t) => est(t, 'reforzar', 2, 3))
    const m = mensajeDeProgreso({ antes: antesSD, resultadosAntes: 2, despues, diasAlExamen: null, estados })
    const { container } = render(<MensajeDeProgreso mensaje={m} alElegir={() => {}} />)
    expect(container.textContent?.match(/subió a Regular/g)).toHaveLength(3)
    expect(container.textContent).toContain('y 3 temas más subieron de nivel.')
  })

  it('(a) después de un simulacro no se ofrece otro: el botón es practicar el tema más flojo', () => {
    const despues = { Fracciones: 'flojo', Ecuaciones: 'flojo', Geometría: 'bien' } as const
    const estados = [est('Fracciones', 'reforzar', 2, 4), est('Ecuaciones', 'reforzar', 0, 3), est('Geometría', 'sabido', 3, 3)]
    const m = mensajeDeProgreso({ antes: { Fracciones: 'flojo', Ecuaciones: 'flojo', Geometría: 'bien' }, resultadosAntes: 2, despues, diasAlExamen: 3, tipo: 'simulacro', estados })
    const alElegir = vi.fn()
    const { container } = render(<MensajeDeProgreso mensaje={m} alElegir={alElegir} />)
    expect(container.textContent).not.toMatch(/Falta poco|Hacer el simulacro/)
    fireEvent.click(screen.getByRole('button', { name: 'Practicar Ecuaciones' }))
    expect(alElegir).toHaveBeenCalledWith({ tipo: 'practicar', tema: 'Ecuaciones' })
  })

  it('(a) después de un simulacro sin temas flojos: volver al plan', () => {
    const m = mensajeDeProgreso({ antes: { A: 'regular' }, resultadosAntes: 2, despues: { A: 'regular' }, diasAlExamen: 2, tipo: 'simulacro' })
    expect(m.paso).toEqual({ tipo: 'plan' })
  })

  it('(a) después de una práctica común con el examen cerca sigue sugiriendo el simulacro', () => {
    const m = mensajeDeProgreso({ antes: { A: 'regular' }, resultadosAntes: 2, despues: { A: 'regular' }, diasAlExamen: 2, tipo: 'practica' })
    expect(m.paso).toEqual({ tipo: 'simulacro' })
  })

  it('(b) un tema con una sola respuesta no «subió» ni «bajó»: no hay dato para decir un nivel', () => {
    const m = mensajeDeProgreso({
      antes: { Uno: 'sin_datos', Dos: 'regular', Tres: 'sin_datos' },
      resultadosAntes: 2,
      despues: { Uno: 'bien', Dos: 'flojo', Tres: 'regular' },
      diasAlExamen: null,
      estados: [est('Uno', 'sabido', 1, 1), est('Dos', 'reforzar', 0, 1), est('Tres', 'reforzar', 2, 3)],
    })
    expect(m.subieron).toEqual([{ tema: 'Tres', a: 'regular' }])
    expect(m.bajaron).toEqual([])
  })

  it('el simulacro del recorrido llega desde la foto guardada (tipo) hasta el mensaje', async () => {
    window.sessionStorage.clear()
    guardarFoto(window.sessionStorage, 7, { niveles: { Fracciones: 'flojo' }, resultados: 1, tipo: 'simulacro' })
    pedirJson.mockResolvedValueOnce({ data: { id: 7, resultados: 2, fechaExamen: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10), estados: [{ tema: 'Fracciones', estado: 'reforzar', correctas: 1, total: 4 }] } })
    const { container } = render(<ProgresoTrasPractica materiaId={7} irA={vi.fn()} />)
    await screen.findByRole('button', { name: 'Practicar Fracciones' })
    expect(container.textContent).not.toMatch(/Falta poco/)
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
    await vaciarPromesas()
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

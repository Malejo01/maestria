// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ListaDelBanco } from './banco-de-preguntas'
import { BANCO as T } from '@/lib/textos'

/** CR4 · El Banco avisa las preguntas que un alumno reportó: una línea con ícono y fecha, solo en esa tarjeta. */
const mc = (n: number) => ({ id: `q${n}`, type: 'multiple_choice', question: `¿Pregunta número ${n}?`, options: ['Uno', 'Dos', 'Tres'], correctAnswer: 0, explanation: '' })
const fila = (n: number, extra: object = {}) => ({ clave: `1:${n}`, quizId: 1, indice: n, cuestionario: 'Tarea', materiaId: 7, materia: 'Mate', unidad: null, tema: 'T', tipo: 'multiple_choice', valoracion: 'sin', creadoEl: '2026-12-01T00:00:00Z', pregunta: mc(n), ...extra })
const FACETAS = { materias: [{ id: 7, nombre: 'Mate' }], unidades: [], temas: ['T'], tipos: ['multiple_choice'] }

function responder(preguntas: object[]) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ preguntas, total: preguntas.length, facetas: FACETAS }), { status: 200 })))
}

beforeEach(() => {
  responder([fila(0), fila(1, { reportada: { veces: 1, ultimoEl: '2026-12-08T15:00:00.000Z' } }), fila(2, { reportada: { veces: 3, ultimoEl: '2026-12-09T15:00:00.000Z' } })])
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('reportadas en el Banco (CR4)', () => {
  it('la línea aparece solo en las tarjetas reportadas, con su ícono y la fecha', async () => {
    render(<ListaDelBanco />)
    const notas = await screen.findAllByText(/Revisala antes de volver a usarla/)
    expect(notas).toHaveLength(2)
    const uno = document.querySelector('[data-pregunta-del-banco="1:1"] [data-reportada]') as HTMLElement
    expect(uno.textContent).toBe(T.reportada('8 de diciembre'))
    expect(uno.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    const varios = document.querySelector('[data-pregunta-del-banco="1:2"] [data-reportada]') as HTMLElement
    expect(varios.textContent).toBe(T.reportadas(3, '9 de diciembre'))
    expect(document.querySelector('[data-pregunta-del-banco="1:0"] [data-reportada]')).toBeNull()
  })

  it('el aviso no dice quién reportó ni trae enlaces ni botones propios', async () => {
    render(<ListaDelBanco />)
    await screen.findAllByText(/Revisala antes/)
    const nota = document.querySelector('[data-reportada]') as HTMLElement
    expect(nota.querySelector('a, button')).toBeNull()
  })

  it('no bloquea: la tarjeta reportada se puede elegir', async () => {
    const onElegir = vi.fn()
    render(<ListaDelBanco onElegir={onElegir} elegidas={new Map()} />)
    await screen.findAllByText(/Revisala antes/)
    const casilla = document.querySelector('[data-pregunta-del-banco="1:1"] input[type="checkbox"]') as HTMLInputElement
    expect(casilla.disabled).toBe(false)
    fireEvent.click(casilla)
    await waitFor(() => expect(onElegir).toHaveBeenCalledTimes(1))
    expect(onElegir.mock.calls[0][0].clave).toBe('1:1')
  })

  it('CR6a · el aviso es neutro (sin color de alarma), el ícono sigue en text-flojo y remite a la página del grupo', async () => {
    render(<ListaDelBanco />)
    await screen.findAllByText(/Revisala antes/)
    const nota = document.querySelector('[data-reportada]') as HTMLElement
    expect(nota.className).toContain('border-borde')
    expect(nota.className).toContain('bg-superficie-suave')
    expect(nota.className).not.toContain('bg-flojo-fondo')
    expect(nota.className).not.toContain('border-flojo')
    expect(nota.querySelector('svg')?.getAttribute('class')).toContain('text-flojo')
    expect(nota.textContent).toContain('El motivo está en la página del grupo.')
  })
})

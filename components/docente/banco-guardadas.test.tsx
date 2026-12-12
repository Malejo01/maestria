// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ListaDelBanco } from './banco-de-preguntas'
import { cambiosDelFormulario, numeroDelCampo, soloLoQueCambio } from './editar-guardada'
import { BANCO_GUARDADAS as G } from '@/lib/textos'

const mc = { type: 'multiple_choice', question: '¿Cuál es par?', options: ['3', '8'], correctAnswer: 1, explanation: 'x' }
const fila = (extra: object) => ({ clave: 'k', quizId: 0, indice: 0, cuestionario: '', materiaId: 7, materia: 'Mate', unidad: null, tema: 'Pares', tipo: 'multiple_choice', valoracion: 'sin', creadoEl: '2026-12-01T00:00:00Z', pregunta: mc, ...extra })
const respuesta = {
  preguntas: [fila({ clave: 'g:5', guardadaId: 5 }), fila({ clave: '3:0', quizId: 3, cuestionario: 'Tarea de pares', pregunta: { ...mc, question: 'Otra de una tarea' } })],
  total: 2,
  facetas: { materias: [{ id: 7, nombre: 'Mate' }], unidades: [], temas: ['Pares'], tipos: ['multiple_choice'] },
}
const llamadas: { url: string; init?: RequestInit }[] = []

beforeEach(() => {
  llamadas.length = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.push({ url, init })
      if (init?.method === 'PATCH') return new Response(JSON.stringify({ pregunta: mc }), { status: 200 })
      if (init?.method === 'DELETE') return new Response(JSON.stringify({ ok: true }), { status: 200 })
      return new Response(JSON.stringify(respuesta), { status: 200 })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('el banco con guardadas (AP3)', () => {
  it('marca las guardadas y sólo a ésas les da editar y sacar', async () => {
    render(<ListaDelBanco />)
    await screen.findByText(G.etiqueta)
    expect(screen.getByText('De «Tarea de pares»')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: new RegExp(`^${G.editar}`) })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: /^Sacar del banco/ })).toHaveLength(1)
  })

  it('las fórmulas se dibujan, no salen como LaTeX crudo', async () => {
    const b = String.fromCharCode(92)
    respuesta.preguntas[0] = fila({ clave: 'g:5', guardadaId: 5, pregunta: { ...mc, question: `¿Cuánto es $2 - ${b}frac{3}{4}$?` } }) as never
    render(<ListaDelBanco />)
    await screen.findByText(G.etiqueta)
    await waitFor(() => expect(document.querySelector('.katex')).toBeTruthy())
    expect(document.querySelector('.katex-html')?.textContent ?? "").not.toContain(`${b}frac`)
    expect(document.body.textContent).not.toContain('$2')
    respuesta.preguntas[0] = fila({ clave: 'g:5', guardadaId: 5 }) as never
  })

  it('«Sólo las que guardé» filtra en el servidor', async () => {
    render(<ListaDelBanco />)
    await screen.findByText(G.etiqueta)
    fireEvent.click(screen.getByRole('checkbox', { name: G.soloGuardadas }))
    await waitFor(() => expect(llamadas.some((l) => l.url.includes('guardadas=1'))).toBe(true))
  })

  it('editar manda los cambios a la copia guardada y recarga', async () => {
    render(<ListaDelBanco />)
    await screen.findByText(G.etiqueta)
    fireEvent.click(screen.getByRole('button', { name: /^Editar:/ }))
    expect(screen.getByText(G.editarAviso)).toBeTruthy()
    fireEvent.change(screen.getByLabelText(G.enunciado), { target: { value: '¿Cuál es impar?' } })
    fireEvent.click(screen.getByLabelText(G.esLaCorrecta(1)))
    fireEvent.click(screen.getByRole('button', { name: G.guardar2 }))
    await screen.findByText(G.editada)
    const patch = llamadas.find((l) => l.init?.method === 'PATCH')!
    expect(patch.url).toBe('/api/teacher/banco/guardadas/5')
    expect(JSON.parse(String(patch.init!.body))).toEqual({ enunciado: '¿Cuál es impar?', correcta: 0 })
  })

  it('sacar pide confirmación y borra sólo la guardada', async () => {
    render(<ListaDelBanco />)
    await screen.findByText(G.etiqueta)
    fireEvent.click(screen.getByRole('button', { name: /^Sacar del banco:/ }))
    fireEvent.click(screen.getByRole('button', { name: G.confirmarBorrar }))
    await screen.findByText(G.borrada)
    expect(llamadas.filter((l) => l.init?.method === 'DELETE').map((l) => l.url)).toEqual(['/api/teacher/banco/guardadas/5'])
  })

  it('LS359 · un doble clic en «Sí, sacar» manda un solo DELETE', async () => {
    render(<ListaDelBanco />)
    await screen.findByText(G.etiqueta)
    fireEvent.click(screen.getByRole('button', { name: /^Sacar del banco:/ }))
    const confirmar = screen.getByRole('button', { name: G.confirmarBorrar })
    fireEvent.click(confirmar)
    fireEvent.click(confirmar)
    await screen.findByText(G.borrada)
    expect(llamadas.filter((l) => l.init?.method === 'DELETE')).toHaveLength(1)
  })
})

describe('cambiosDelFormulario', () => {
  const f = { enunciado: 'e', explicacion: 'x', opciones: ['a', 'b'], unica: 1, varias: [0], verdadero: false, numero: '4,5', aceptadas: 'Lima\n\n lima ' }
  it('arma lo que se manda por tipo', () => {
    expect(cambiosDelFormulario('multiple_choice', f)).toMatchObject({ opciones: ['a', 'b'], correcta: 1 })
    expect(cambiosDelFormulario('multiple_response', f)).toMatchObject({ correcta: [0] })
    expect(cambiosDelFormulario('true_false', f)).toEqual({ enunciado: 'e', explicacion: 'x', correcta: false })
    expect(cambiosDelFormulario('numeric', f)).toMatchObject({ correcta: 4.5 })
    expect(cambiosDelFormulario('short_answer', f)).toMatchObject({ correcta: ['Lima', 'lima'] })
    expect(cambiosDelFormulario('essay', f)).toEqual({ enunciado: 'e', explicacion: 'x' })
  })
})

describe('editar: validación numérica y sólo lo que cambió', () => {
  it('un campo vacío o con letras no es un número', () => {
    expect(numeroDelCampo('')).toBeNull()
    expect(numeroDelCampo('  ')).toBeNull()
    expect(numeroDelCampo('abc')).toBeNull()
    expect(numeroDelCampo('4,5')).toBe(4.5)
    expect(numeroDelCampo('0')).toBe(0)
  })
  it('sólo se manda lo que cambió: el enunciado solo no toca la respuesta', () => {
    const original = { type: 'numeric', question: '6x7', correctAnswer: 0.5, explanation: '', fraccion: { numerador: 1, denominador: 2 } }
    const f = { enunciado: '¿6 por 7?', explicacion: '', opciones: [], unica: 0, varias: [], verdadero: false, numero: '0,5', aceptadas: '' }
    expect(soloLoQueCambio(cambiosDelFormulario('numeric', f), original)).toEqual({ enunciado: '¿6 por 7?' })
    expect(soloLoQueCambio(cambiosDelFormulario('numeric', { ...f, enunciado: '6x7', numero: '3' }), original)).toEqual({ correcta: 3 })
  })
})

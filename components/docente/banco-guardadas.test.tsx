// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ListaDelBanco } from './banco-de-preguntas'
import { cambiosDelFormulario } from './editar-guardada'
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
    expect(JSON.parse(String(patch.init!.body))).toMatchObject({ enunciado: '¿Cuál es impar?', correcta: 0, opciones: ['3', '8'] })
  })

  it('sacar pide confirmación y borra sólo la guardada', async () => {
    render(<ListaDelBanco />)
    await screen.findByText(G.etiqueta)
    fireEvent.click(screen.getByRole('button', { name: /^Sacar del banco:/ }))
    fireEvent.click(screen.getByRole('button', { name: G.confirmarBorrar }))
    await screen.findByText(G.borrada)
    expect(llamadas.filter((l) => l.init?.method === 'DELETE').map((l) => l.url)).toEqual(['/api/teacher/banco/guardadas/5'])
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

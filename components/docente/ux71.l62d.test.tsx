// @vitest-environment jsdom
/** ux71 · Tres detalles del armado de la tarea. */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cuantasNombraElBoton, repartoDeArmar } from '@/lib/programas-compartidos-banco-armar'
import { textoDelContador } from '@/lib/revisa-y-aproba'
import { BANCO_EN_ARMAR, COMPARTIR_TAREA, REVISA_Y_APROBA } from '@/lib/textos'
import type { Question, TeacherQuiz } from '@/lib/types'
import { dejarPasar } from '@/tests/lib/turnos'
import { TeacherQuizReview } from '@/components/teacher-quiz-review'
import { ElegirDelBanco } from './banco-de-preguntas'
import { RevisarCuestionario } from './revisar-cuestionario'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const una = { id: 'q1', type: 'true_false', question: 'Enunciado', correctAnswer: true, explanation: 'x', topic: 't', topicName: 'Tema' } as Question

describe('1 · «Solo del banco» sin llegar al mínimo', () => {
  const reparto = (disponibles: number) => repartoDeArmar({ fuente: 'solo', cantidad: 20, manuales: 0, disponibles, minimo: 5 })
  it('el botón no nombra una cantidad que no se puede armar', () => {
    expect(BANCO_EN_ARMAR.revisar(cuantasNombraElBoton(reparto(3), 3))).toBe('Revisar las preguntas')
    expect(BANCO_EN_ARMAR.revisar(cuantasNombraElBoton(reparto(8), 8))).toBe('Revisar las 8 preguntas')
  })
  it('dice qué hacer', () => {
    expect(BANCO_EN_ARMAR.noLlegaAlMinimo(5)).toBe('Solo con el banco no se llega a 5 preguntas, el mínimo de una tarea. Sumá temas o formatos, o pasá a Mezcla.')
  })
})

describe('2 · junto a «Listo: guardar», revisar es opcional', () => {
  it('el contador de siempre no cambia', () => {
    expect(textoDelContador(0, 5)).toBe('0 de 5 revisadas')
  })
  it('al generar', () => {
    render(
      <RevisarCuestionario titulo="T" total={1} estado="listo" preguntas={[{ id: 'q1', indice: 1, pregunta: una }]}
        onEditar={vi.fn()} onRehacer={vi.fn()} onBorrar={vi.fn()} onCompletarFaltantes={vi.fn()} onGuardar={vi.fn()} guardando={false} />,
    )
    expect(document.querySelector('[data-contador-revisadas]')?.textContent).toBe('0 de 1 revisada (es opcional)')
  })
  it('con ediciones, «es opcional» queda pegado a las revisadas', () => {
    expect(`${textoDelContador(0, 5, true)} · ${REVISA_Y_APROBA.editadas(2)}`).toBe('0 de 5 revisadas (es opcional) · 2 editadas')
  })
  const quiz = { id: 1, userId: 'u', teacherProgramId: 1, title: 'T', subjectName: 'M', mode: 'mixto', status: 'saved', selectedTopics: [], questionCount: 1, questions: [una], createdAt: '2026-12-30T00:00:00Z', updatedAt: '2026-12-30T00:00:00Z' } as TeacherQuiz
  it.each([
    ['con borrador («Listo: guardar»)', true, '0 de 1 revisada (es opcional)'],
    ['en una tarea ya guardada', false, '0 de 1 revisada'],
  ])('en «Editar preguntas», %s', (_, borrador, esperado) => {
    render(<TeacherQuizReview quiz={{ ...quiz, borrador }} onClose={() => {}} onSaved={() => {}} />)
    expect(document.querySelector('[data-contador-revisadas]')?.textContent).toBe(esperado)
  })
})

describe('3 · «Sumar del banco» con el banco vacío', () => {
  const montar = (preguntas: unknown[], materiaId: number) => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ preguntas }), { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    render(<ElegirDelBanco materiaId={materiaId} temas={[]} elegidas={new Map()} onCambiar={() => {}} />)
    return fetch
  }
  const boton = () => screen.queryByRole('button', { name: SUMAR })
  const SUMAR = 'Sumar del banco'
  it('sin preguntas, no hay botón', async () => {
    const fetch = montar([], 11)
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toBe('/api/teacher/banco?materia=11')
    await dejarPasar(20)
    expect(boton()).toBeNull()
  })
  it('con preguntas, sí', async () => {
    montar([{ clave: '1:0' }], 12)
    await waitFor(() => expect(boton()).not.toBeNull())
  })
  it('si no se pudo leer, queda (el diálogo dice el error)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    render(<ElegirDelBanco materiaId={13} temas={[]} elegidas={new Map()} onCambiar={() => {}} />)
    await waitFor(() => expect(boton()).not.toBeNull())
  })
  it.each([
    ['sin el campo', '{}'],
    ['con otro formato', '{"total":0}'],
    ['con el campo en null', '{"preguntas":null}'],
    ['con un texto en el campo', '{"preguntas":""}'],
    ['con un cuerpo null', 'null'],
    ['que no es JSON', '<html></html>'],
  ])('una respuesta %s no rompe: el botón queda', async (_, cuerpo) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(cuerpo, { status: 200 })))
    render(<ElegirDelBanco materiaId={14} temas={[]} elegidas={new Map()} onCambiar={() => {}} />)
    await waitFor(() => expect(boton()).not.toBeNull())
  })
  it('sin red, el botón queda', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('sin red'))))
    render(<ElegirDelBanco materiaId={15} temas={[]} elegidas={new Map()} onCambiar={() => {}} />)
    await waitFor(() => expect(boton()).not.toBeNull())
  })
})

describe('después de mandar sin alumnos', () => {
  it('la bajada no repite el título', () => {
    expect(COMPARTIR_TAREA.lista.sinAlumnos.detalle).toBe('Pasale este link a tu alumno: entra con su nombre y la ve.')
  })
})

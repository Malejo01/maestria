// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, it, vi } from 'vitest'
import { cuerpoMandado, esperarEnElPedido, pedidoAlModelo } from '@/tests/ayudas/contrato-ia'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: {} }, status: 'authenticated' }) }))

import { QuizPista } from './quiz-pista'
import { base } from '@/lib/pregunta-alumno.ejemplos'
import type { Question } from '@/lib/types'

// Las cerradas (opciones, V/F) nunca van a la IA: llevan la pista general. Se prueba con una abierta y el chequeo prendido.
const pregunta = { ...base, id: 'q1', type: 'short_answer', question: '¿Quién escribió El matadero?', acceptedAnswers: ['Echeverría'] } as Question

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('L67-2 · la pista', () => {
  it('la pregunta, la respuesta que no hay que decir, la materia y el año llegan al modelo', async () => {
    vi.stubEnv('MAESTRIA_MODELO_VERIFICAR_PREGUNTA', 'anthropic/claude-sonnet-5-5')
    vi.stubEnv('ANTHROPIC_API_KEY', 'clave-de-prueba')
    const f = vi.fn(async (..._: unknown[]) => Response.json({ pista: 'x' }))
    vi.stubGlobal('fetch', f)
    render(<QuizPista question={pregunta} contexto={{}} respondida={false} nivel="Secundario" grado="4to Año" materia="Literatura argentina" />)
    fireEvent.click(screen.getByRole('button', { name: /Pedir una pista/ }))
    await waitFor(() => cuerpoMandado(f, '/api/quiz/pista'))
    esperarEnElPedido(await pedidoAlModelo('/api/quiz/pista', cuerpoMandado(f, '/api/quiz/pista')), '¿Quién escribió El matadero?', 'Echeverría', 'Literatura argentina', '4º Año')
  })
})

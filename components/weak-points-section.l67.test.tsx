// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, it, vi } from 'vitest'
import { cuerpoMandado, esperarEnElPedido, pedidoAlModelo } from '@/tests/ayudas/contrato-ia'
import { WeakPointsSection } from './weak-points-section'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('L67-2 · «Errores que se repiten»', () => {
  it('la materia, el tema, el año, el nivel y la confusión llegan al modelo', async () => {
    const f = vi.fn(async (..._: unknown[]) => new Response('{"questions":[]}'))
    vi.stubGlobal('fetch', f)
    render(<WeakPointsSection weakPoints={[{ topic: 't1', topicName: 'La parábola', subject: 'Geometría analítica', count: 2, nivel: 'Secundario', grado: '4to Año', misconceptionType: 'confunde foco y vértice' }]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver Geometría analítica' }))
    fireEvent.click(await screen.findByRole('button', { name: /Entrenar \(3 preguntas\)/ }))
    await waitFor(() => cuerpoMandado(f, '/api/generate-quiz'))
    esperarEnElPedido(await pedidoAlModelo('/api/generate-quiz', cuerpoMandado(f, '/api/generate-quiz')), 'Geometría analítica', 'La parábola', '4º Año', 'Secundario', 'confunde foco y vértice')
  })
})

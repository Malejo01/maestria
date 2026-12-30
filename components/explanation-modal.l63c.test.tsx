// @vitest-environment jsdom
/**
 * L63 · La revancha apunta a la confusión: lo que manda la ventana llega al modelo con la opción que
 * eligió y la correcta. La ruta es la de verdad; la IA está simulada y no se llama a ningún modelo.
 */
import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ generateObject: vi.fn() }))
vi.mock('ai', () => ({ generateObject: m.generateObject, generateText: vi.fn() }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: () => ({ modelo: { modelId: 'simulado' } }) }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: async () => ({ ok: true, finish: async () => {}, fail: async () => {} }) }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))

import { POST } from '@/app/api/quiz/revancha/route'
import { ExplanationModal } from './explanation-modal'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('la revancha le cuenta a la IA qué se confundió', () => {
  it('el prompt lleva la opción elegida y la correcta', async () => {
    m.generateObject.mockResolvedValue({
      object: { question: '¿Cuánto es 2 + 2?', options: ['3', '4', '5', '6'], correctAnswer: 1, explanation: 'Sumá.' },
      usage: { inputTokens: 1, outputTokens: 1 },
    })
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => POST(new Request(`http://x.test${url}`, init)))

    render(
      <ExplanationModal
        open
        onClose={() => {}}
        initialMode="revancha"
        question="¿Cuánto es 1/2 + 1/3?"
        userAnswer="dos quintos"
        correctAnswer="cinco sextos"
        explanation="Buscá un denominador común."
        topic="t1"
        topicName="Fracciones"
        subject="Matemática"
      />,
    )

    await waitFor(() => expect(m.generateObject).toHaveBeenCalled())
    const { system } = m.generateObject.mock.calls[0][0] as { system: string }
    expect(system).toContain('- Opción que eligió por error: "dos quintos"')
    expect(system).toContain('- Respuesta correcta: "cinco sextos"')
  })
})

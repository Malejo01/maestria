// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { GeneracionEnVivo } from '@/hooks/use-generar-en-vivo'
import { REVISAR_CUESTIONARIO as T } from '@/lib/textos'
import type { TeacherQuiz } from '@/lib/types'

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))

import { RevisionEnVivo } from './revision-en-vivo'

/** L49 · C600: sin conexión, el aviso de agregar dice qué hacer. */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const quiz = {
  id: 7, title: 'Tarea ficticia', mode: 'teorico', borrador: true, questionCount: 1,
  questions: [{ id: 'q1', type: 'true_false', question: 'Enunciado', correctAnswer: true, explanation: 'x', topic: 't', topicName: 'Tema' }],
} as unknown as TeacherQuiz

describe('C600 · agregar sin conexión', () => {
  it('el aviso lleva la descripción', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    render(
      <RevisionEnVivo
        vivo={{ estado: 'inactivo', preguntas: [], avisos: [], cancelar: vi.fn() } as unknown as GeneracionEnVivo}
        fuente={{ tipo: 'borrador', quiz }}
        resolverMateria={async () => 3}
        cuerpoParaAgregar={{ mode: 'teorico' }}
        alCerrar={vi.fn()} alGuardar={vi.fn()} alBloquear={vi.fn()} alMandar={vi.fn()} alProbar={vi.fn()}
      />,
    )
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: T.agregar })) })
    expect(toast).toHaveBeenCalledWith({ variant: 'destructive', title: T.noSePudoAgregar, description: 'Revisá tu conexión y probá de nuevo.' })
  })
})

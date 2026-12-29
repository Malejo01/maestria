// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Portada } from './portada'
import { armarBorrador, claveDeBorrador, serializarBorrador } from '@/lib/borrador-cuestionario'
import { CUESTIONARIO_EMPEZADO, PORTAL } from '@/lib/textos'
import type { Answer, Question, QuizConfig } from '@/lib/types'

/** L53 (C654): «Seguí con…» dice que hay un cuestionario a medias. Datos ficticios. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), getProviders: async () => ({}), useSession: () => ({ data: null, status: 'unauthenticated' }) }))

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const preguntas = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, type: 'multiple_choice', question: `q${i}`, options: ['a', 'b', 'c', 'd'], correctAnswer: 0, explanation: '', topic: 't', topicName: 'Tema' }) as Question)

function dejarEmpezado(viewerId: string, materiaId: number) {
  const borrador = armarBorrador(
    {
      config: { subject: `autodidacta-${materiaId}`, subjectName: 'Materia', topics: [], mode: 'practico', questionCount: 10, autodidacta: { programId: materiaId, tipo: 'practica' } } as unknown as QuizConfig,
      questions: preguntas,
      answers: preguntas.slice(0, 3).map((q) => ({ type: 'multiple_choice', questionId: q.id, questionText: '', isCorrect: true, topic: 't', topicName: 'Tema', explanation: '', options: ['a', 'b', 'c', 'd'], selectedAnswer: 0, correctAnswer: 0 }) as Answer),
      currentIndex: 3,
      startedAt: null,
    },
    { ahora: new Date() },
  )!
  localStorage.setItem(claveDeBorrador(viewerId, `materia-${materiaId}`), serializarBorrador(borrador))
}

const portal = { id: 1, slug: 'instituto-demo', nombre: 'Instituto Demo', descripcion: '', materias: 0, carreras: [] }
const montar = () =>
  render(<Portada portal={portal} quien={{ nombre: 'Ana', esInvitado: true }} viewerId="inv-1" empezadas={[{ id: 7, nombre: 'Álgebra' }, { id: 8, nombre: 'Física' }]} />)

describe('«Seguí con…» con un cuestionario a medias', () => {
  it('dice cuántas van y «Seguir donde estaba»; la otra materia queda igual', async () => {
    dejarEmpezado('inv-1', 7)
    montar()
    const conBorrador = await screen.findByRole('link', { name: /Álgebra/ })
    expect(conBorrador.textContent).toContain(CUESTIONARIO_EMPEZADO.progreso(3, 10))
    expect(conBorrador.textContent).toContain(CUESTIONARIO_EMPEZADO.seguir)
    const sin = screen.getByRole('link', { name: /Física/ })
    expect(sin.textContent).not.toContain('respondida')
    expect(sin.textContent).toContain(PORTAL.portada.seguir)
  })

  it('lo empezado por otra persona en el mismo navegador no se muestra', async () => {
    dejarEmpezado('otra', 7)
    montar()
    expect((await screen.findByRole('link', { name: /Álgebra/ })).textContent).not.toContain('respondida')
  })
})

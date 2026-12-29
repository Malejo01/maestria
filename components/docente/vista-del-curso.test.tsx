// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/lib/store'
import { VistaDelCurso } from './vista-del-curso'

const base = { teacherQuizId: 101, title: 'Revolución de Mayo', mode: 'mixto' as const, questionCount: 5, createdAt: '2026-12-01T00:00:00Z', tipo: 'tarea' as const, opensAt: null, dueAt: null, maxAttempts: 1, attemptsUsed: 0, bestScore: null, ultimoIntentoId: null }
const vista = {
  cursos: [{ id: 7, nombre: '3.º B' }, { id: 5, nombre: '2.º A' }],
  curso: { id: 7, nombre: '3.º B', materia: 'Historia', docente: 'Prof. Ficticia' },
  tareas: [{ ...base, id: 1, state: 'disponible' as const }, { ...base, id: 2, title: 'Vieja', dueAt: '2026-12-02T00:00:00Z', state: 'vencida' as const }],
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('EQE6.3 · Ver como alumno', () => {
  it('marca el curso que se mira y deja elegir otro', () => {
    render(<VistaDelCurso {...vista} />)
    expect(screen.getByRole('link', { name: '3.º B' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: '2.º A' }).getAttribute('href')).toBe('/aulas?curso=5')
  })

  it('abrir una tarea es la vista previa: no guarda nada', async () => {
    const pedidos = vi.fn(async () => Response.json({ quiz: { id: 101, title: 'Revolución de Mayo', mode: 'mixto', questions: [{ id: 'p1', type: 'true_false', question: '¿?', correctAnswer: true }], selected_topics: [], question_count: 1 } }))
    vi.stubGlobal('fetch', pedidos)
    render(<VistaDelCurso {...vista} />)
    await userEvent.click(screen.getByRole('button', { name: /Empezar tarea/ }))
    await waitFor(() => expect(useAppStore.getState().currentQuiz?.config?.previewOnly).toBe(true))
    expect(useAppStore.getState().currentQuiz?.config?.assignmentId).toBeUndefined()
    expect(pedidos).toHaveBeenCalledTimes(1)
  })

  it('sin tareas, lleva al curso', () => {
    render(<VistaDelCurso {...vista} tareas={[]} />)
    expect(screen.getByRole('link', { name: 'Ir al curso' }).getAttribute('href')).toBe('/teacher/grupos/7')
  })
})

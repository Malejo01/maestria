// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MandarTareaAlGrupo } from './mandar-tarea-al-grupo'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/components/share-quiz-dialog', () => ({ ShareQuizDialog: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const fila = (id: number, title: string, created_at: string, question_count: number) => ({ id, title, created_at, question_count, user_id: 'd', teacher_program_id: 1 })

function servidor(quizzes: unknown[]) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ quizzes }), { status: 200 })))
}

const dibujar = () => render(<MandarTareaAlGrupo abierto onCambiar={() => {}} grupoId={4} materiaId={1} alMandar={() => {}} />)

describe('MandarTareaAlGrupo — tareas con el mismo nombre (AG7)', () => {
  it('dos tareas con el mismo título se distinguen por la fecha y las preguntas', async () => {
    servidor([
      fila(1, 'Diagnóstico integral · Lengua', '2026-11-19T15:00:00Z', 7),
      fila(2, 'Diagnóstico integral · Lengua', '2026-11-22T15:00:00Z', 10),
      fila(3, 'Otra tarea', '2026-11-22T15:00:00Z', 5),
    ])
    dibujar()
    expect(await screen.findByText('Otra tarea')).toBeTruthy()
    const titulos = screen.getAllByText(/Diagnóstico integral · Lengua/).map((n) => n.textContent)
    expect(titulos).toHaveLength(2)
    expect(new Set(titulos).size).toBe(2)
    expect(titulos[0]).toMatch(/7 preguntas/)
    expect(titulos[1]).toMatch(/10 preguntas/)
  })

  it('AQ2 · «N preguntas» una sola vez: si el título ya lo trae, debajo sólo va el tiempo', async () => {
    servidor([
      fila(1, 'Diagnóstico integral · Lengua', '2026-11-19T15:00:00Z', 7),
      fila(2, 'Diagnóstico integral · Lengua', '2026-11-22T15:00:00Z', 10),
      fila(3, 'Otra tarea', '2026-11-22T15:00:00Z', 5),
    ])
    dibujar()
    expect(await screen.findByText('Otra tarea')).toBeTruthy()
    const botones = Array.from(document.querySelectorAll('li button'))
    expect(botones[0].textContent).toMatch(/7 preguntas/)
    expect((botones[0].textContent?.match(/preguntas/g) ?? []).length).toBe(1)
    // La que no se repite conserva «5 preguntas · unos N min».
    expect(botones[2].textContent).toMatch(/5 preguntas · unos [0-9]+ min/)
  })

  it('sin repetidos, el título queda igual', async () => {
    servidor([fila(1, 'Tarea A', '2026-11-19T15:00:00Z', 7), fila(2, 'Tarea B', '2026-11-19T15:00:00Z', 7)])
    dibujar()
    expect(await screen.findByText('Tarea A')).toBeTruthy()
    expect(screen.getByText('Tarea B')).toBeTruthy()
  })
})

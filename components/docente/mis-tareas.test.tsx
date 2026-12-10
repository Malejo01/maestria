// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PanelDocente } from '@/components/docente/use-panel-docente'
import type { TeacherQuiz } from '@/lib/types'
import { MIS_TAREAS as T, EXPORTAR_MOODLE, EXAMEN_IMPRESO, TAREA_IMPRESA } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/hooks/use-generar-en-vivo', () => ({ useGenerarEnVivo: () => ({}) }))
vi.mock('@/components/docente/revision-en-vivo', () => ({ RevisionEnVivo: () => null }))
vi.mock('@/components/teacher-quiz-review', () => ({ TeacherQuizReview: () => null }))
vi.mock('@/components/share-quiz-dialog', () => ({ ShareQuizDialog: () => null }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))

import { MisTareas } from './mis-tareas'

// Con o sin el plan del docente (BM2b), la tarjeta no tiene que pedir nada real.
vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))

afterEach(cleanup)

const temas = ['Oferta y demanda', 'Elasticidad', 'Inflación', 'Desempleo', 'Comercio exterior', 'Política fiscal']
const quiz = {
  id: 5,
  userId: 'u',
  teacherProgramId: 1,
  title: 'Primer parcial',
  subjectName: 'Economía',
  mode: 'mixto',
  status: 'active',
  selectedTopics: temas.map((name, i) => ({ id: `t${i}`, name })),
  questionCount: 10,
  questions: [],
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
} as unknown as TeacherQuiz

function panel(extra: Partial<PanelDocente> = {}) {
  return {
    handleDeleteQuiz: vi.fn(),
    handleRunQuiz: vi.fn(),
    handlePreviewQuiz: vi.fn(),
    handleExportQuiz: vi.fn(),
    quizSubjectFilter: 'todas',
    setQuizSubjectFilter: vi.fn(),
    performedQuizzes: [],
    revisandoQuiz: null,
    setRevisandoQuiz: vi.fn(),
    exportingQuizId: null,
    sharingQuiz: null,
    setSharingQuiz: vi.fn(),
    setVersion: vi.fn(),
    tareasLeidas: true,
    teacherPrograms: [],
    teacherQuizzes: [quiz],
    teacherSection: 'cuestionarios',
    setTeacherQuizzes: vi.fn(),
    setTeacherSection: vi.fn(),
    ...extra,
  } as unknown as PanelDocente
}

describe('Tarjeta de «Mis tareas» (BM2g)', () => {
  it('resume los temas con «y N más» y despliega la lista completa', async () => {
    const { container } = render(<MisTareas panel={panel()} />)
    const detalle = container.querySelector('details')!
    const resumen = detalle.querySelector('summary')!
    expect(resumen.textContent).toMatch(/y \d+ temas? más$/)
    expect(resumen.textContent).not.toContain(';')
    expect(detalle.open).toBe(false)
    await userEvent.click(resumen)
    expect(detalle.open).toBe(true)
    // Está la lista completa, con todos los temas.
    const completo = detalle.querySelector('p')!.textContent!
    for (const t of temas) expect(completo).toContain(t)
  })

  it('deja «Mandar» y «Revisá y aprobá» a la vista y el resto en el menú «Más»', async () => {
    render(<MisTareas panel={panel()} />)
    expect(screen.getByRole('button', { name: /^Mandar/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.revisar })).toBeTruthy()
    expect(screen.queryByText(T.verComoAlumno)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: T.masAria('Primer parcial') }))
    for (const nombre of [T.verComoAlumno, T.probar, TAREA_IMPRESA.abrir, EXAMEN_IMPRESO.abrir, T.borrar]) {
      expect(await screen.findByRole('menuitem', { name: new RegExp(nombre.replace(/[()]/g, '.')) })).toBeTruthy()
    }
    expect(screen.getByRole('menuitem', { name: `${EXPORTAR_MOODLE.boton}: ${EXPORTAR_MOODLE.xml}` })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: `${EXPORTAR_MOODLE.boton}: ${EXPORTAR_MOODLE.gift}` })).toBeTruthy()
  })

  it('«Borrar tarea» del menú pide confirmación en el lugar y no borra todavía', async () => {
    const p = panel()
    render(<MisTareas panel={p} />)
    await userEvent.click(screen.getByRole('button', { name: T.masAria('Primer parcial') }))
    await userEvent.click(await screen.findByRole('menuitem', { name: T.borrar }))
    expect(await screen.findByRole('button', { name: T.confirmarBorrado })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.noBorrar })).toBeTruthy()
    expect(p.handleDeleteQuiz).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: T.confirmarBorrado }))
    expect(p.handleDeleteQuiz).toHaveBeenCalledWith(5)
  })
})

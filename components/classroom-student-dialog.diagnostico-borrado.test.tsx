// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ClassroomStudentDialog } from './classroom-student-dialog'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('EQD1.4 · un diagnóstico sin su cuestionario, en «Cuestionarios resueltos»', () => {
  it('dice «Diagnóstico», no «Práctica libre»', async () => {
    const intento = { id: 1, mode: 'practico', score: 6, passed: true, totalQuestions: 5, correctAnswers: 3, attemptNumber: null, completedAt: '2026-12-01T12:00:00Z', assignmentTitle: null, diagnostico: true }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ attempts: [intento], topics: [], tips: [], aReforzar: [], practicasExtra: null }), { status: 200 })))
    render(<ClassroomStudentDialog classroomId={4} student={{ userId: 'u', displayName: 'Ana', isVerified: true }} onOpenChange={() => {}} />)
    expect(await screen.findByText('Diagnóstico')).toBeTruthy()
    expect(document.body.textContent).not.toContain('Práctica libre')
  })
})

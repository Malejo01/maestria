// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ClassroomStudentDialog } from './classroom-student-dialog'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('EQB36.1b · «Cuestionarios resueltos» con un intento sin nada calificado', () => {
  it('dice «Falta corregir», sin nota ni «0/3»', async () => {
    const intento = { id: 1, mode: 'practico', score: null, sinCalificar: true, passed: false, totalQuestions: 3, correctAnswers: 0, attemptNumber: null, completedAt: '2026-12-01T12:00:00Z', assignmentTitle: 'Tarea 1' }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ attempts: [intento], topics: [], tips: [], aReforzar: [], practicasExtra: null }), { status: 200 })))
    render(<ClassroomStudentDialog classroomId={4} student={{ userId: 'u', displayName: 'Ana', isVerified: true }} onOpenChange={() => {}} />)
    expect(await screen.findByText('Falta corregir')).toBeTruthy()
    expect(document.body.textContent).not.toContain('0/3')
  })
})

describe('EQB40.1 · la nota parcial no va en verde ni en rojo', () => {
  it('color neutro', async () => {
    const intento = { id: 1, mode: 'practico', score: 10, porCorregir: 2, passed: true, totalQuestions: 5, correctAnswers: 3, attemptNumber: null, completedAt: '2026-12-01T12:00:00Z', assignmentTitle: 'Tarea 1' }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ attempts: [intento], topics: [], tips: [], aReforzar: [], practicasExtra: null }), { status: 200 })))
    render(<ClassroomStudentDialog classroomId={4} student={{ userId: 'u', displayName: 'Ana', isVerified: true }} onOpenChange={() => {}} />)
    const celda = (await screen.findByText('faltan 2 por corregir')).closest('td')!
    expect(celda.className).toContain('text-texto')
    expect(celda.className).not.toMatch(/text-logrado|text-flojo/)
  })
})

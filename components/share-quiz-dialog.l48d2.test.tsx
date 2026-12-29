// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

import { ShareQuizDialog } from './share-quiz-dialog'
import { olvidarLecturas } from '@/lib/pedir-json'
import { cuerpoDeBloqueo } from '@/lib/planes'
import type { TeacherQuiz } from '@/lib/types'

/** L48 (revisión) · El 402 no deja «Mandar» apagado para siempre: cambiar de grupo o de destinatarios lo levanta. */
const quiz = { id: 9, teacherProgramId: 3, title: 'T', subjectName: 'M', status: 'saved', selectedTopics: [], questions: [], questionCount: 0 } as unknown as TeacherQuiz
const grupo = (id: number, name: string) => ({ id, name, join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 2 })
const ALUMNOS = [{ clave: 'u:u1', userId: 'u1', invitacionId: null, nombre: 'Alumna Ficticia', pendiente: false }]
const SIN_CUPO = cuerpoDeBloqueo({ estado: 'activo', tipo: 'particular', nivel: 1, alumnos: 5, cupo: 5, cupoGratis: 2, cuestionarios: null, topeCuestionarios: 10, modalidad: 'curso' } as never, 'sin_cupo', {})
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })

function servidor(grupos: ReturnType<typeof grupo>[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return json(SIN_CUPO, 402)
      if (url === '/api/teacher/classrooms') return json({ classrooms: grupos })
      if (url.startsWith('/api/teacher/onboarding/grupo')) return json({ cursoDelInstituto: false })
      if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: ALUMNOS })
      return json({ alumnos: [] })
    }),
  )
}
const mandar = () => screen.getByRole('button', { name: /^Mandar/ }) as HTMLButtonElement
const frenar = async () => {
  await waitFor(() => expect(mandar().disabled).toBe(false))
  fireEvent.click(mandar())
  fireEvent.click(await screen.findByRole('button', { name: 'Volver' }))
  expect(mandar().disabled).toBe(true)
}

afterEach(async () => {
  cleanup()
  olvidarLecturas()
  await new Promise<void>((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
})

describe('después de un 402', () => {
  it('elegir otro grupo vuelve a habilitar «Mandar» y saca el error', async () => {
    servidor([grupo(4, 'Grupo A'), grupo(5, 'Grupo B')])
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={quiz} />)
    fireEvent.click(await screen.findByRole('button', { name: /Grupo A/ }))
    await frenar()
    fireEvent.click(screen.getByRole('button', { name: /Grupo B/ }))
    await waitFor(() => expect(mandar().disabled).toBe(false))
    expect(screen.queryByText(SIN_CUPO.error)).toBeNull()
  })
  it('cambiar los destinatarios también', async () => {
    servidor([grupo(4, 'Grupo A')])
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={quiz} />)
    const elegir = (await screen.findByLabelText('Elegir alumnos')) as HTMLInputElement
    await waitFor(() => expect(elegir.disabled).toBe(false))
    await frenar()
    fireEvent.click(elegir)
    fireEvent.click(await screen.findByRole('checkbox', { name: /Alumna Ficticia/ }))
    await waitFor(() => expect(mandar().disabled).toBe(false))
    expect(screen.queryByText(SIN_CUPO.error)).toBeNull()
  })
})

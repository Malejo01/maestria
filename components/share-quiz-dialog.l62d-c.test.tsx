// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

import { ShareQuizDialog } from './share-quiz-dialog'
import { olvidarLecturas } from '@/lib/pedir-json'
import { COMPARTIR_TAREA, TAREA_PARA_VARIOS } from '@/lib/textos'
import type { TeacherQuiz } from '@/lib/types'

/** L62-3 · «Mandala a los que faltan» no cambia las fechas: si la docente las había tocado, se lo dice. */
const quiz = { id: 9, teacherProgramId: 3, title: 'T', subjectName: 'M', status: 'saved', selectedTopics: [], questions: [], questionCount: 0 } as unknown as TeacherQuiz
const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 0 }
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })

let cuerpos: Record<string, unknown>[] = []
function servidor() {
  cuerpos = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        const cuerpo = JSON.parse(String(init.body))
        cuerpos.push(cuerpo)
        return cuerpo.sumarALosQueFaltan ? json({ destinatarios: 3 }) : json({ error: TAREA_PARA_VARIOS.yaMandada, codigo: 'yaMandada' }, 409)
      }
      if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
      if (url.startsWith('/api/teacher/onboarding/grupo')) return json({ cursoDelInstituto: false })
      if (url.includes('/destinatarios')) return json({ disponible: false, permitido: false, alumnos: [] })
      return json({ alumnos: [] })
    }),
  )
}
afterEach(async () => {
  cleanup()
  olvidarLecturas()
  await new Promise<void>((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
})

const LINEA = 'Se manda con las fechas que ya tenía.'

const rechazada = async (antes: () => Promise<void> = async () => {}) => {
  servidor()
  render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={quiz} />)
  const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
  await waitFor(() => expect(boton.disabled).toBe(false))
  await antes()
  expect(screen.queryByText(LINEA)).toBeNull()
  fireEvent.click(boton)
  await screen.findByRole('button', { name: TAREA_PARA_VARIOS.mandarALosQueFaltan })
}

describe('L62-3 · las fechas tocadas en el diálogo', () => {
  it('sin tocarlas, el botón va solo', async () => {
    await rechazada()
    expect(screen.queryByText(LINEA)).toBeNull()
  })
  it('con «Desde» tocado, dice que se manda con las que ya tenía', async () => {
    await rechazada(async () => {
      fireEvent.click(screen.getByRole('button', { name: COMPARTIR_TAREA.mandar.opciones.mostrar }))
      fireEvent.change(await screen.findByLabelText(COMPARTIR_TAREA.mandar.desde), { target: { value: '2027-01-12T10:00' } })
    })
    expect(screen.getByText(LINEA)).toBeTruthy()
  })
})

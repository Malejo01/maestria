// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

import { ShareQuizDialog } from './share-quiz-dialog'
import { olvidarLecturas } from '@/lib/pedir-json'
import { TAREA_PARA_VARIOS } from '@/lib/textos'
import type { TeacherQuiz } from '@/lib/types'

/** L62-3 · «Mandala a los que faltan» es del grupo que rechazó: con otro grupo elegido, no queda. */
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
      if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO, { ...GRUPO, id: 5, name: '4.º B', join_code: 'DEF' }] })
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

describe('L62-3 · al cambiar de grupo', () => {
  it('se van el aviso y el botón', async () => {
    servidor()
    render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={quiz} />)
    fireEvent.click(await screen.findByRole('button', { name: /3\.º A/ }))
    const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
    await waitFor(() => expect(boton.disabled).toBe(false))
    fireEvent.click(boton)
    await screen.findByRole('button', { name: TAREA_PARA_VARIOS.mandarALosQueFaltan })
    fireEvent.click(screen.getByRole('button', { name: /4\.º B/ }))
    await waitFor(() => expect(screen.queryByRole('button', { name: TAREA_PARA_VARIOS.mandarALosQueFaltan })).toBeNull())
    expect(screen.queryByText(TAREA_PARA_VARIOS.yaMandada)).toBeNull()
  })
})

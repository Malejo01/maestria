// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

import { ShareQuizDialog } from './share-quiz-dialog'
import { olvidarLecturas } from '@/lib/pedir-json'
import { COMPARTIR_TAREA, CURSO_DEL_INSTITUTO } from '@/lib/textos'
import type { TeacherQuiz } from '@/lib/types'

/** L59 (K9): en un grupo de un curso del instituto, ni el mensaje ni el link llevan `/aula/<código>`. */
const quiz = { id: 9, teacherProgramId: 3, title: 'T', subjectName: 'M', status: 'saved', selectedTopics: [], questions: [], questionCount: 0 } as unknown as TeacherQuiz
const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC234', status: 'open', teacher_program_id: 3, member_count: 2 }
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })

function servidor({ codigos = [GRUPO.join_code] as string[], alMandar = { assignment: { id: 77 } } as object } = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return json(alMandar)
      if (url === '/api/teacher/classrooms') return json({ classrooms: [GRUPO] })
      if (url === '/api/teacher/grupos-del-curso') return json({ codigos })
      if (url.startsWith('/api/teacher/onboarding/grupo')) return json({ cursoDelInstituto: false })
      if (url.includes('/destinatarios')) return json({ disponible: false, permitido: false, alumnos: [] })
      return json({ alumnos: [] })
    }),
  )
}
async function mandar() {
  render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={quiz} />)
  const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
  await waitFor(() => expect(boton.disabled).toBe(false))
  fireEvent.click(boton)
  await screen.findByRole('button', { name: COMPARTIR_TAREA.lista.cerrar })
}
const campos = () => [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')].map((c) => c.value)

afterEach(async () => {
  cleanup()
  olvidarLecturas()
  await new Promise<void>((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
})

describe('K9 · mandar la tarea a un grupo de un curso del instituto', () => {
  it('el link y el mensaje son los de la tarea, sin el código ni «no necesitás cuenta»', async () => {
    servidor()
    await mandar()
    const link = `${window.location.origin}/aulas?tarea=77`
    const [delLink, mensaje] = campos()
    expect(delLink).toBe(link)
    expect(mensaje).toContain(link)
    expect(mensaje).toContain(CURSO_DEL_INSTITUTO.porLaTarea.pie)
    expect(mensaje).not.toContain('no necesitás cuenta')
    expect(document.body.innerHTML).not.toContain('/aula/ABC234')
    expect(screen.getByLabelText(CURSO_DEL_INSTITUTO.porLaTarea.link)).toBeTruthy()
    expect(screen.queryByText(COMPARTIR_TAREA.lista.recordatorio)).toBeNull()
    expect(screen.queryByText(COMPARTIR_TAREA.lista.recordatorioEnCurso)).toBeNull()
  })

  it('el botón copia el link de la tarea', async () => {
    const copiar = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: copiar }, configurable: true })
    servidor()
    await mandar()
    fireEvent.click(screen.getByRole('button', { name: COMPARTIR_TAREA.lista.copiarLink }))
    await waitFor(() => expect(copiar).toHaveBeenCalledWith(`${window.location.origin}/aulas?tarea=77`))
  })

  it('sin link de la tarea, va la línea de K9 y nada para copiar', async () => {
    servidor({ alMandar: { ok: true } })
    await mandar()
    expect(screen.getByText(CURSO_DEL_INSTITUTO.mandarElLinkDelCurso)).toBeTruthy()
    expect(screen.queryByRole('button', { name: COMPARTIR_TAREA.lista.copiarLink })).toBeNull()
    expect(screen.queryByRole('button', { name: COMPARTIR_TAREA.lista.copiarMensaje })).toBeNull()
    expect(document.body.innerHTML).not.toContain('/aula/ABC234')
  })

  it('un grupo común sigue con su link por código', async () => {
    servidor({ codigos: [] })
    await mandar()
    const [delLink, mensaje] = campos()
    expect(delLink).toBe(`${window.location.origin}/aula/ABC234`)
    expect(mensaje).toContain('/aula/ABC234')
    expect(mensaje).toContain('no necesitás cuenta')
  })
})

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ShareQuizDialog } from './share-quiz-dialog'
import { Toaster } from '@/components/ui/toaster'
import { toast } from '@/hooks/use-toast'
import type { TeacherQuiz } from '@/lib/types'
import { AVISOS_DE_EXITO } from '@/lib/textos'

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ classrooms: [], alumnos: [] }), { status: 200 })))
})
afterEach(async () => {
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

const tarea = { id: 9, teacherProgramId: 3, title: 'T', subjectName: 'M', status: 'saved', selectedTopics: [], questions: [], questionCount: 0 } as unknown as TeacherQuiz

async function abrir() {
  const cerrar = vi.fn()
  await act(async () => {
    render(
      <>
        <ShareQuizDialog open onOpenChange={cerrar} onExportMoodle={() => {}} quiz={tarea} />
        <Toaster />
      </>,
    )
  })
  return cerrar
}

describe('ShareQuizDialog · ux82: un solo Esc', () => {
  it('sin aviso encima, un Esc cierra una sola vez', async () => {
    const cerrar = await abrir()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(cerrar.mock.calls).toEqual([[false]])
  })

  it('con «Exportación lista» encima, el primer Esc ya cierra el diálogo', async () => {
    const cerrar = await abrir()
    await act(async () => void toast({ title: AVISOS_DE_EXITO.exportacion.titulo }))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(cerrar.mock.calls).toEqual([[false]])
  })
})

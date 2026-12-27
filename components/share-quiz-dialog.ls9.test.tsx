// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useEffect, useState } from 'react'
import type { TeacherQuiz } from '@/lib/types'

// Cuenta cuántas veces se MONTA el contenido interno: usePlanDocente lo llama el interno y nada más.
const montajes = vi.hoisted(() => ({ n: 0 }))
vi.mock('@/components/docente/use-plan-docente', () => ({
  usePlanDocente: () => {
    useEffect(() => {
      montajes.n++
    }, [])
    return { datos: null, cargado: false, recargar: () => {} }
  },
}))

import { ShareQuizDialog } from './share-quiz-dialog'
import { dejarPasar } from '@/tests/lib/turnos'

beforeEach(() => {
  montajes.n = 0
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ classrooms: [], alumnos: [] }), { status: 200 })))
})
afterEach(async () => {
  cleanup()
  // Se vacía la cola de lo que quedó en vuelo antes de soltar el fetch.
  await new Promise<void>((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
})

const tarea = { id: 9, teacherProgramId: 3, title: 'T', subjectName: 'M', status: 'saved', selectedTopics: [], questions: [], questionCount: 0 } as unknown as TeacherQuiz

/** Como mis-tareas.tsx: al cerrar, `open` pasa a falso y la tarea a null en el MISMO render. */
function Padre() {
  const [quiz, setQuiz] = useState<TeacherQuiz | null>(tarea)
  const [open, setOpen] = useState(true)
  return (
    <>
      <button type="button" onClick={() => { setOpen(false); setQuiz(null) }}>cerrar</button>
      <button type="button" onClick={() => { setQuiz(tarea); setOpen(true) }}>abrir</button>
      <ShareQuizDialog open={open} onOpenChange={setOpen} onExportMoodle={() => {}} quiz={quiz} />
    </>
  )
}

describe('LS9 · cerrar con quiz=null en el mismo render no remonta el diálogo', () => {
  it('se monta una vez al abrir; cerrar no lo remonta; reabrir sí (estado limpio)', async () => {
    render(<Padre />)
    expect(montajes.n).toBe(1)
    fireEvent.click(screen.getByText('cerrar'))
    // Se deja pasar un rato: comprueba que NO se remonta.
    await dejarPasar(30)
    expect(montajes.n).toBe(1)
    fireEvent.click(screen.getByText('abrir'))
    await waitFor(() => expect(montajes.n).toBe(2))
  })
})

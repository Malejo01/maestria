// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

import { ShareQuizDialog } from './share-quiz-dialog'
import { olvidarLecturas } from '@/lib/pedir-json'
import { FUERA_DEL_CUPO } from '@/lib/textos'
import type { TeacherQuiz } from '@/lib/types'

/** L62 · El aviso de O3 se anuncia: la región ya está montada (vacía) antes de mandar. */
const quiz = { id: 9, teacherProgramId: 3, title: 'T', subjectName: 'M', status: 'saved', selectedTopics: [], questions: [], questionCount: 0 } as unknown as TeacherQuiz
const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 0 }
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })

let posts: unknown[] = []
function servidor({ grupos = [GRUPO], alAbrir = {}, alMandar }: { grupos?: (typeof GRUPO)[]; alAbrir?: object; alMandar?: () => Response } = {}) {
  posts = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        posts.push(url)
        return alMandar ? alMandar() : json({ ok: true })
      }
      if (url === '/api/teacher/classrooms') return json({ classrooms: grupos })
      if (url.startsWith('/api/teacher/onboarding/grupo')) return json({ cursoDelInstituto: false, ...alAbrir })
      if (url.includes('/destinatarios')) return json({ disponible: false, permitido: false, alumnos: [] })
      return json({ alumnos: [] })
    }),
  )
}
const abrir = async (onOpenChange = vi.fn()) => {
  render(<ShareQuizDialog open onOpenChange={onOpenChange} onExportMoodle={() => {}} quiz={quiz} />)
  return onOpenChange
}
const mandar = async () => {
  const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
  await waitFor(() => expect(boton.disabled).toBe(false))
  fireEvent.click(boton)
  return boton
}
afterEach(async () => {
  cleanup()
  olvidarLecturas()
  await new Promise<void>((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
})

describe('O3 · la región viva del aviso', () => {
  it('existe vacía antes de mandar y la MISMA recibe el texto después', async () => {
    servidor({ alMandar: () => json({ ok: true, fueraDelCupo: 2 }) })
    await abrir()
    await screen.findByRole('button', { name: 'Mandar la tarea' })
    const region = document.querySelector('[data-fuera-del-cupo]')!
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    await mandar()
    await waitFor(() => expect(region.textContent).toBe(FUERA_DEL_CUPO.aviso(2)))
    expect(region.isConnected).toBe(true)
  })
  it('el texto a la vista no se lee dos veces', async () => {
    servidor({ alMandar: () => json({ ok: true, fueraDelCupo: 2 }) })
    await abrir()
    await mandar()
    const visible = await screen.findByText(FUERA_DEL_CUPO.aviso(2), { ignore: '[data-anuncio]' })
    expect(visible.getAttribute('aria-hidden')).toBe('true')
  })
})

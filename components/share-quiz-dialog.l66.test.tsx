// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ShareQuizDialog } from './share-quiz-dialog'
import { olvidarLecturas } from '@/lib/pedir-json'
import type { TeacherQuiz } from '@/lib/types'
import { COMPARTIR_TAREA as T } from '@/lib/textos'

/** L66 · A quien ya está adentro no se le dice que entra con su nombre sin cuenta. Datos ficticios. */
const tarea = { id: 9, teacherProgramId: 3, title: 'T', subjectName: 'M', status: 'saved', selectedTopics: [], questions: [], questionCount: 0 } as unknown as TeacherQuiz

async function mandar(miembros: number, contados: number, { envio = {}, delGrupo = {} }: { envio?: object; delGrupo?: object } = {}, desde?: string) {
  olvidarLecturas()
  const grupo = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: miembros, student_count: contados, ...delGrupo }
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    new Response(JSON.stringify(url === '/api/teacher/classrooms' ? { classrooms: [grupo] } : url === '/api/teacher/plan' ? { plan: { modalidad: 'particular' }, renovar: null } : url.includes('/destinatarios') ? { disponible: false, permitido: false, alumnos: [] } : { alumnos: [], ok: true, ...envio }))))
  render(<ShareQuizDialog open onOpenChange={() => {}} onExportMoodle={() => {}} quiz={tarea} />)
  const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
  await waitFor(() => expect(boton.disabled).toBe(false))
  if (desde) {
    fireEvent.click(screen.getByRole('button', { name: 'Poner fechas o límite de intentos' }))
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: desde } })
  }
  fireEvent.click(boton)
  await screen.findByRole('button', { name: T.lista.copiarMensaje })
}

afterEach(async () => {
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

describe('ShareQuizDialog · el recordatorio después de mandar', () => {
  it.each([1, 2])('con los %i ya adentro, lo dice así', async (n) => {
    await mandar(n, n)
    expect(screen.getByText(T.lista.yaAdentro(n))).toBeTruthy()
    expect(screen.queryByText(T.lista.recordatorio)).toBeNull()
  })

  it('el texto dice cuándo les aparece', () => {
    expect(T.lista.yaAdentro(1)).toBe('Ya está adentro: le aparece cuando entra.')
    expect(T.lista.yaAdentro(2)).toBe('Ya están adentro: les aparece cuando entran.')
  })

  it('con la tarea programada no dice que ya les aparece, ni que entran sin cuenta', async () => {
    await mandar(2, 2, {}, '2999-01-01T12:00')
    expect(screen.queryByText(T.lista.yaAdentro(2))).toBeNull()
    expect(screen.queryByText(T.lista.recordatorio)).toBeNull()
  })

  it.each([
    ['con alguno fuera del cupo', { envio: { fueraDelCupo: 1 } }],
    ['si no se pudieron contar los invitados', { delGrupo: { sinContarInvitados: true } }],
  ])('%s, no afirma que entraron todos', async (_caso, extra) => {
    await mandar(2, 2, extra)
    expect(screen.getByText(T.lista.recordatorio)).toBeTruthy()
    expect(screen.queryByText(T.lista.yaAdentro(2))).toBeNull()
  })

  it.each([['con uno que todavía no entró', 1, 2], ['sin nadie', 0, 0]])('%s, el de siempre', async (_caso, miembros, contados) => {
    await mandar(miembros, contados)
    expect(screen.getByText(T.lista.recordatorio)).toBeTruthy()
  })
})

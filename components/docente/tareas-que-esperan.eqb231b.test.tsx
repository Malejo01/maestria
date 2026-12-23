// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { TareasQueEsperan } from '@/components/docente/tareas-que-esperan'

/** EQB23.1b · A quien ya tiene cuenta no se le dice «cuando entre»: lo que falta es que la entregue. */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function conTareas(assignments: object[]) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ assignments }), { status: 200 })))
}

describe('EQB23.1b · tareas que esperan', () => {
  it('con cuenta: «Todavía no la entregó»', async () => {
    conTareas([{ teacher_quiz_id: 1 }])
    render(<TareasQueEsperan classroomId={5} userId="u1" />)
    expect(await screen.findByText('Ya le mandaste 1 tarea. Todavía no la entregó.', {}, { timeout: 5000 })).toBeTruthy()
  })

  it('con cuenta y varias: «Todavía no entregó ninguna»', async () => {
    conTareas([{ teacher_quiz_id: 1 }, { teacher_quiz_id: 2 }])
    render(<TareasQueEsperan classroomId={5} userId="u1" />)
    expect(await screen.findByText('Ya le mandaste 2 tareas. Todavía no entregó ninguna.', {}, { timeout: 5000 })).toBeTruthy()
  })

  it('invitación: sigue diciendo «cuando entre»', async () => {
    conTareas([{ teacher_quiz_id: 1 }])
    render(<TareasQueEsperan classroomId={5} invitacionId={7} />)
    expect(await screen.findByText('Ya le mandaste 1 tarea. La va a ver cuando entre.', {}, { timeout: 5000 })).toBeTruthy()
  })
})

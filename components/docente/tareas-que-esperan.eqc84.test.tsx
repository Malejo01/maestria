// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { TareasQueEsperan } from './tareas-que-esperan'
import { MIS_ALUMNOS } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const tarea = (id: number) => ({ id, teacher_quiz_id: id, abierta: true, state: 'disponible', dueAt: null, opensAt: null, destinatarios: null })

describe('EQC8.4 · tareas que esperan, con dos grupos', () => {
  it('cuenta las de todos sus grupos', async () => {
    const fetch = vi.fn(async (url: string) => new Response(JSON.stringify({ assignments: [tarea(url.includes('/3/') ? 1 : 2)] }), { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    render(<TareasQueEsperan classroomId={[3, 4]} userId="alu-1" />)
    expect(await screen.findByText(MIS_ALUMNOS.tareasSinEntregar(2))).toBeTruthy()
  })
})

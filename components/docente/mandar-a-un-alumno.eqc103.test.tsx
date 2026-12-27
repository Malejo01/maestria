// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MandarAUnAlumno } from './mandar-a-un-alumno'
import { LINK_PERSONAL, MANDAR_A_ALUMNOS as T, PROGRAMA_PENDIENTE } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'

/**
 * EQC10.3 · El diálogo «Mandarle una tarea» con nombres largos, y a la docente de curso le habla de «curso».
 * jsdom no mide anchos: de lo primero solo se fijan las clases que dejan partir el texto; el ancho se mira en pantalla.
 */
const grupos = [
  { classroomId: 3, nombre: 'A', materiaId: 31, materia: 'Física' },
  { classroomId: 5, nombre: 'B', materiaId: 32, materia: 'Química' },
]
const tareas = [
  { id: 1, title: 'Tarea uno', teacher_program_id: 31, question_count: 5, status: 'saved', tipo: 'tarea', borrador: null },
  { id: 2, title: 'Tarea dos', teacher_program_id: 31, question_count: 5, status: 'saved', tipo: 'tarea', borrador: null },
]
let modalidad: 'curso' | 'particular'
let rechazo: string

beforeEach(() => {
  modalidad = 'curso'
  rechazo = ''
  olvidarLecturas()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const ok = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200 })
      if (url.startsWith('/api/teacher/plan')) return ok({ plan: { modalidad } })
      if (url.startsWith('/api/teacher/quizzes')) return ok({ quizzes: tareas })
      if (init?.method === 'POST' && rechazo) return new Response(JSON.stringify({ error: rechazo }), { status: 409 })
      if (init?.method === 'POST') return ok({ assignments: [] })
      // La tarea uno ya va a todo el grupo.
      return ok({ assignments: [{ teacher_quiz_id: 1 }] })
    }),
  )
})
afterEach(async () => {
  cleanup()
  await new Promise<void>((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
})

async function abrir() {
  render(
    <MandarAUnAlumno destino={{ userId: 'u1' }} nombre="Ana" linkPersonal={{ classroomId: 3 }} inicial={{ disponible: true, permitido: true, grupos, tareas }} />,
  )
  fireEvent.click(screen.getByRole('button', { name: T.ficha.boton }))
  await screen.findByText('Tarea dos')
}
const clases = (el: Element, ...esperadas: string[]) => {
  for (const c of esperadas) expect(el.className.split(' ')).toContain(c)
}
const PARTE_EN_RENGLONES = ['whitespace-normal', '[overflow-wrap:anywhere]', 'max-w-full', 'min-w-0']

describe('EQC10.3 · B · la docente de curso', () => {
  const deGrupo = /\bgrupos?\b/i

  it('lee «curso» en la pregunta, el detalle y la tarea que ya tiene', async () => {
    await abrir()
    expect(await screen.findByText('En qué curso')).toBeTruthy()
    expect(screen.getByText('La recibe esta persona; el resto del curso no la ve si no se la mandaste.')).toBeTruthy()
    expect(await screen.findByText('Ya la tiene: está mandada a todo el curso')).toBeTruthy()
    expect(screen.getByRole('dialog').textContent).not.toMatch(deGrupo)
  })

  it('y en el rechazo del servidor', async () => {
    rechazo = T.errores.yaCerro
    await abrir()
    await screen.findByText('En qué curso')
    fireEvent.click(screen.getByRole('radio', { name: /Tarea dos/ }))
    fireEvent.click(screen.getByRole('button', { name: T.ficha.mandar('Ana') }))
    expect(await screen.findByText('Esa tarea ya cerró. Armale una nueva o reabrila desde el curso.')).toBeTruthy()
  })

  // EQC10.5: el vocabulario va sobre los textos fijos, no sobre el nombre de la materia que trae el error.
  it('en un rechazo con el nombre de la materia, el nombre queda como está', async () => {
    rechazo = PROGRAMA_PENDIENTE.bloqueo.mandar('Teoría de grupos')
    await abrir()
    await screen.findByText('En qué curso')
    fireEvent.click(screen.getByRole('radio', { name: /Tarea dos/ }))
    fireEvent.click(screen.getByRole('button', { name: T.ficha.mandar('Ana') }))
    expect((await screen.findByRole('alert')).textContent).toBe(rechazo)
  })

  it('a la particular le queda igual', async () => {
    modalidad = 'particular'
    await abrir()
    expect(await screen.findByText(T.ficha.materia)).toBeTruthy()
    expect(screen.getByText(T.ficha.detalleParticular)).toBeTruthy()
  })
})

describe('EQC10.3 · A · con nombres largos no se corta (clases; el ancho se mira en pantalla)', () => {
  it('la columna del diálogo, los fieldset y los botones dejan partir el texto', async () => {
    await abrir()
    clases(screen.getByRole('dialog'), 'grid-cols-[minmax(0,1fr)]')
    for (const f of document.querySelectorAll('fieldset')) clases(f, 'min-w-0')
    clases(screen.getByRole('button', { name: 'Física · A' }), ...PARTE_EN_RENGLONES, 'min-h-11', 'h-auto', 'shrink')
    clases(screen.getByRole('button', { name: T.ficha.mandar('Ana') }), ...PARTE_EN_RENGLONES, 'min-h-11', 'h-auto', 'shrink')
    clases(screen.getByRole('heading'), '[overflow-wrap:anywhere]')
  })

  it('y en «hecho», el título y «Copiar link para…» también', async () => {
    await abrir()
    fireEvent.click(screen.getByRole('radio', { name: /Tarea dos/ }))
    fireEvent.click(screen.getByRole('button', { name: T.ficha.mandar('Ana') }))
    await screen.findByText(T.ficha.hecho('Ana'))
    clases(screen.getByRole('heading'), '[overflow-wrap:anywhere]')
    clases(screen.getByRole('button', { name: LINK_PERSONAL.copiar('Ana') }), ...PARTE_EN_RENGLONES, 'min-h-11', 'shrink')
  })
})

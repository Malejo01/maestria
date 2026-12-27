// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const { startQuiz, setActiveView, toast } = vi.hoisted(() => ({ startQuiz: vi.fn(), setActiveView: vi.fn(), toast: vi.fn() }))
vi.mock('@/lib/store', () => ({
  useAppStore: (sel: (s: unknown) => unknown) => sel({ startQuiz, setActiveView, getUsedQuestionIds: () => ['q0'] }),
}))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))

import { PracticarTema, PREGUNTAS_POR_TEMA } from './practicar-tema'
import { MIS_TAREAS_ALUMNO } from '@/lib/textos'
import type { StudentClassroom } from '@/lib/types'

const T = MIS_TAREAS_ALUMNO.secciones
const grupo = { id: 3, subjectName: 'Matemática', nivel: 'Secundario', grado: '4to Año', teacherProgramId: 7, units: [], assignments: [] } as unknown as StudentClassroom
const tema = { id: 't1', name: 'Ecuaciones de primer grado' }
const pregunta = { id: 'g1', question: '¿x?', type: 'multiple_choice', options: ['1', '2'], correctAnswer: 0 }

beforeEach(() => vi.clearAllMocks())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('AK2 · «Practicar [tema]»', () => {
  it('el botón lleva el nombre completo del tema', () => {
    render(<PracticarTema classroom={grupo} tema={tema} />)
    expect(screen.getByRole('button', { name: T.practicarTema(tema.name) })).toBeTruthy()
  })

  it('EQD2.5 · el title tampoco dice «Importadas»', () => {
    render(<PracticarTema classroom={grupo} tema={{ id: 't2', name: 'Importadas' }} />)
    expect(screen.getByRole('button').getAttribute('title')).toBe('Sin tema')
  })

  it('LS4 · con soloTema el botón muestra el tema y su nombre accesible empieza por ese texto y dice «practicar» (LS217b)', () => {
    render(<PracticarTema classroom={grupo} tema={tema} soloTema />)
    const boton = screen.getByRole('button', { name: T.practicarTemaSolo(tema.name) })
    expect(boton.textContent).toBe(tema.name)
  })

  it('un clic genera una vez, marca el origen y empieza la práctica del grupo (sin tarea)', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ questions: [pregunta, pregunta] }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    render(<PracticarTema classroom={grupo} tema={tema} />)
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(startQuiz).toHaveBeenCalledTimes(1))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const cuerpo = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(cuerpo).toMatchObject({ origen: 'practica-grupo', teacherProgramId: 7, topics: [tema], previousQuestionIds: ['q0'] })
    const [config] = startQuiz.mock.calls[0]
    expect(config).toMatchObject({ classroomId: 3, topics: [tema] })
    expect(config.assignmentId).toBeUndefined()
    expect(setActiveView).toHaveBeenCalledWith('quiz')
  })

  it('si no hay preguntas o el servidor rechaza, avisa y no empieza', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ questions: [], error: 'Tu profe todavía no abrió ese tema para practicar. Elegí uno de la lista.' }), { status: 403 })))
    render(<PracticarTema classroom={grupo} tema={tema} />)
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(toast).toHaveBeenCalled())
    expect(startQuiz).not.toHaveBeenCalled()
    expect(toast.mock.calls[0][0].title).toBe(T.noSePudo)
  })
});

describe('AK2 · un solo cuestionario por vez', () => {
  it('dos clics seguidos generan uno solo', async () => {
    let resolver: (r: Response) => void = () => {}
    const fetchMock = vi.fn(() => new Promise<Response>((r) => (resolver = r)))
    vi.stubGlobal('fetch', fetchMock)
    render(<PracticarTema classroom={grupo} tema={tema} />)
    const boton = screen.getByRole('button')
    fireEvent.click(boton)
    fireEvent.click(boton)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    resolver(new Response(JSON.stringify({ questions: [pregunta] }), { status: 200 }))
    await waitFor(() => expect(startQuiz).toHaveBeenCalledTimes(1))
  })

  it('mientras otro arma (bloqueado) el botón está deshabilitado y no genera', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(<PracticarTema classroom={grupo} tema={tema} bloqueado />)
    const boton = screen.getByRole('button') as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    fireEvent.click(boton)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('avisa cuándo arma y cuándo termina, para bloquear a los demás', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ questions: [] }), { status: 200 })))
    const alCambiar = vi.fn()
    render(<PracticarTema classroom={grupo} tema={tema} alCambiar={alCambiar} />)
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(alCambiar).toHaveBeenLastCalledWith(false))
    expect(alCambiar.mock.calls[0]).toEqual([true])
  })
})

describe('BE6 · avisos de la práctica de un tema', () => {
  it('con menos preguntas que las pedidas, avisa cuántas llegaron', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ questions: [pregunta, pregunta] }), { status: 200 })))
    render(<PracticarTema classroom={grupo} tema={tema} />)
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(startQuiz).toHaveBeenCalledTimes(1))
    expect(toast.mock.calls[0][0].title).toBe(T.llegaronMenos(2, PREGUNTAS_POR_TEMA))
  })

  it('con todas las pedidas, no avisa', async () => {
    const todas = Array.from({ length: PREGUNTAS_POR_TEMA }, () => pregunta)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ questions: todas }), { status: 200 })))
    render(<PracticarTema classroom={grupo} tema={tema} />)
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(startQuiz).toHaveBeenCalledTimes(1))
    expect(toast).not.toHaveBeenCalled()
  })

  it('si no llega ninguna, dice que no pudo armar preguntas buenas', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ questions: [] }), { status: 200 })))
    render(<PracticarTema classroom={grupo} tema={tema} />)
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(toast).toHaveBeenCalled())
    expect(toast.mock.calls[0][0].description).toBe(T.ningunaBuena)
    expect(startQuiz).not.toHaveBeenCalled()
  })

  it('el botón que arma lleva el borde de acción', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    render(<PracticarTema classroom={grupo} tema={tema} />)
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(screen.getByRole('button').className).toContain('border-accion'))
  })
})

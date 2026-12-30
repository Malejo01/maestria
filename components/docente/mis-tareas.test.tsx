// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { SessionContext } from 'next-auth/react'
import { useAprobadasLocales } from '@/hooks/use-borrador-local'
import { EVENTO_TAREA_MANDADA } from '@/lib/eventos'
import type { Question } from '@/lib/types'
import userEvent from '@testing-library/user-event'
import type { PanelDocente } from '@/components/docente/use-panel-docente'
import type { TeacherQuiz } from '@/lib/types'
import { olvidarLecturas } from '@/lib/pedir-json'
import { MIS_TAREAS as T, PANEL_DOCENTE, REVISA_Y_APROBA, EXPORTAR_MOODLE, EXAMEN_IMPRESO, TAREA_IMPRESA } from '@/lib/textos'

const url = vi.hoisted(() => ({ query: '' }))
const avisar = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.query), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: avisar }) }))
vi.mock('@/hooks/use-generar-en-vivo', () => ({ useGenerarEnVivo: () => ({}) }))
vi.mock('@/components/docente/revision-en-vivo', () => ({ RevisionEnVivo: () => null }))
vi.mock('@/components/teacher-quiz-review', () => ({ TeacherQuizReview: () => null }))
const dialogoDeMandar = vi.hoisted(() => vi.fn())
vi.mock('@/components/share-quiz-dialog', () => ({
  ShareQuizDialog: (props: unknown) => {
    dialogoDeMandar(props)
    return null
  },
}))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))

import { dejarPasar } from '@/tests/lib/turnos'
import { MisTareas } from './mis-tareas'

// Con o sin el plan del docente (BM2b), la tarjeta no tiene que pedir nada real.
// LS136 · Las lecturas del montaje (GET) quedan colgadas: contestar `{}` después de la última aserción movía el estado fuera de act.
const FETCH_POR_DEFECTO = vi.fn((_url: string, init?: RequestInit) => (init?.method && init.method !== 'GET' ? Promise.resolve(new Response('{}', { status: 200 })) : new Promise<Response>(() => {})))
vi.stubGlobal('fetch', FETCH_POR_DEFECTO)

afterEach(cleanup)

const temas = ['Oferta y demanda', 'Elasticidad', 'Inflación', 'Desempleo', 'Comercio exterior', 'Política fiscal']
const quiz = {
  id: 5,
  userId: 'u',
  teacherProgramId: 1,
  title: 'Primer parcial',
  subjectName: 'Economía',
  mode: 'mixto',
  status: 'active',
  selectedTopics: temas.map((name, i) => ({ id: `t${i}`, name })),
  questionCount: 10,
  questions: [],
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
} as unknown as TeacherQuiz

function panel(extra: Partial<PanelDocente> = {}) {
  return {
    handleDeleteQuiz: vi.fn(),
    handleRunQuiz: vi.fn(),
    handlePreviewQuiz: vi.fn(),
    handleExportQuiz: vi.fn(),
    quizSubjectFilter: 'todas',
    setQuizSubjectFilter: vi.fn(),
    performedQuizzes: [],
    revisandoQuiz: null,
    setRevisandoQuiz: vi.fn(),
    exportingQuizId: null,
    sharingQuiz: null,
    setSharingQuiz: vi.fn(),
    setVersion: vi.fn(),
    tareasLeidas: true,
    historialLeido: true,
    teacherPrograms: [],
    teacherQuizzes: [quiz],
    teacherSection: 'cuestionarios',
    setTeacherQuizzes: vi.fn(),
    setTeacherSection: vi.fn(),
    ...extra,
  } as unknown as PanelDocente
}

describe('Tarjeta de «Mis tareas» (BM2g)', () => {
  it('una tarea sin aprobar tiene una sola acción principal: «Revisá y aprobá para mandar»', async () => {
    const sinAprobar = { ...quiz, status: 'pending_share' } as unknown as TeacherQuiz
    render(<MisTareas panel={panel({ teacherQuizzes: [sinAprobar] })} />)
    expect(screen.getByRole('button', { name: new RegExp('^' + REVISA_Y_APROBA.revisarParaMandar) })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Mandar/ })).toBeNull()
    expect(screen.queryByRole('button', { name: T.revisar })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: T.masAria('Primer parcial') }))
    expect(await screen.findByRole('menuitem', { name: T.verComoAlumno })).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: T.revisar })).toBeNull()
  })

  it('resume los temas con «y N más» y despliega la lista completa', async () => {
    const { container } = render(<MisTareas panel={panel()} />)
    const detalle = container.querySelector('details')!
    const resumen = detalle.querySelector('summary')!
    expect(resumen.textContent).toMatch(/y \d+ temas? más$/)
    expect(resumen.textContent).not.toContain(';')
    expect(detalle.open).toBe(false)
    await userEvent.click(resumen)
    expect(detalle.open).toBe(true)
    // Está la lista completa, con todos los temas.
    const completo = detalle.querySelector('p')!.textContent!
    for (const t of temas) expect(completo).toContain(t)
  })

  it('EQB30.2 · la pestaña interna dice «Las que armé» (incluye las ya mandadas) y a 390 la tarjeta externa va sin borde ni padding', () => {
    const { container } = render(<MisTareas panel={panel()} />)
    const nombres = screen.getAllByRole('tab').map((t) => t.textContent ?? '')
    expect(nombres.some((n) => n.startsWith('Las que armé ('))).toBe(true)
    expect(nombres.some((n) => n.includes('Guardadas'))).toBe(false)
    const tarjeta = container.querySelector('section')!
    for (const c of ['border-0', 'p-0', 'sm:border', 'sm:p-4']) expect(tarjeta.className).toContain(c)
  })

  it('LS38 · las pestañas «Las que armé» y Hechas miden al menos 44 px', () => {
    render(<MisTareas panel={panel()} />)
    const pestanas = screen.getAllByRole('tab')
    expect(pestanas).toHaveLength(2)
    for (const p of pestanas) {
      expect(p.className).toContain('min-h-11')
      expect(p.className).not.toContain('min-h-9')
    }
  })

  it('LS16 · un tema sin nombre no rompe la lista: se descarta y se ven los demás', () => {
    const conHueco = { ...quiz, selectedTopics: [{ id: 'a' }, { id: 'b', name: '' }, { id: 'c', name: 'Fracciones' }, null] } as unknown as TeacherQuiz
    render(<MisTareas panel={panel({ teacherQuizzes: [conHueco] })} />)
    expect(screen.getByText('Primer parcial')).toBeTruthy()
    expect(screen.getByText('Fracciones')).toBeTruthy()
  })

  it('deja «Mandar» y «Revisá y aprobá» a la vista y el resto en el menú «Más»', async () => {
    render(<MisTareas panel={panel()} />)
    expect(screen.getByRole('button', { name: /^Mandar/ })).toBeTruthy()
    // Con la tarea aprobada, «Revisá y aprobá» es del menú, no un botón al lado de «Mandar».
    expect(screen.queryByRole('button', { name: T.revisar })).toBeNull()
    expect(screen.queryByText(T.verComoAlumno)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: T.masAria('Primer parcial') }))
    for (const nombre of [T.revisar, T.verComoAlumno, T.probar, TAREA_IMPRESA.abrir, EXAMEN_IMPRESO.abrir, T.borrar]) {
      expect(await screen.findByRole('menuitem', { name: new RegExp(nombre.replace(/[()]/g, '.')) })).toBeTruthy()
    }
    expect(screen.getByRole('menuitem', { name: `${EXPORTAR_MOODLE.boton}: ${EXPORTAR_MOODLE.xml}` })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: `${EXPORTAR_MOODLE.boton}: ${EXPORTAR_MOODLE.gift}` })).toBeTruthy()
  })

  it('LS228 · ninguna entrada del menú lleva ícono: el texto queda alineado', async () => {
    render(<MisTareas panel={panel()} />)
    await userEvent.click(screen.getByRole('button', { name: T.masAria('Primer parcial') }))
    const items = await screen.findAllByRole('menuitem')
    expect(items.length).toBeGreaterThan(5)
    for (const item of items) expect(item.querySelector('svg'), item.textContent ?? '').toBeNull()
  })

  it.each([
    ['sin un grupo con miembros', 0, 'Imprimir o exportar'],
    ['con un grupo con miembros', 2, 'Mandar a mi curso'],
    ['si la lectura de los grupos falla', null, 'Imprimir o exportar'],
  ])('ux79 · materia de un curso del instituto %s', async (_n, miembros, texto) => {
    olvidarLecturas()
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const cuerpo =
        url === '/api/teacher/grupos-del-curso' ? { codigos: [], grupos: [], materias: [1] }
        : url === '/api/teacher/classrooms' ? { classrooms: [{ id: 4, teacher_program_id: 1, status: 'open', member_count: miembros }] }
        : { plan: { modalidad: 'curso', alumnos: 12 } }
      return new Response(JSON.stringify(cuerpo), { status: url === '/api/teacher/classrooms' && miembros === null ? 500 : 200 })
    }))
    try {
      await act(async () => {
        render(<MisTareas panel={panel()} />)
      })
      expect(await screen.findByRole('button', { name: new RegExp('^' + texto) })).toBeTruthy()
      if (!miembros) expect(screen.queryByRole('button', { name: /^Mandar/ })).toBeNull()
    } finally {
      vi.stubGlobal('fetch', FETCH_POR_DEFECTO)
      olvidarLecturas()
    }
  })

  it('BM2b · con el plan leído (curso), «Mandar» nombra a quién llega (la lectura colgada por defecto no cubre este caso)', async () => {
    olvidarLecturas()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ plan: { modalidad: 'curso', alumnos: 12 } }), { status: 200 })))
    try {
      await act(async () => {
        render(<MisTareas panel={panel()} />)
      })
      expect(await screen.findByRole('button', { name: new RegExp('^' + T.mandarSegun('curso', 12)) })).toBeTruthy()
    } finally {
      vi.stubGlobal('fetch', FETCH_POR_DEFECTO)
      olvidarLecturas()
    }
  })

  it('«Borrar tarea» del menú pide confirmación en el lugar y no borra todavía', async () => {
    const p = panel()
    render(<MisTareas panel={p} />)
    await userEvent.click(screen.getByRole('button', { name: T.masAria('Primer parcial') }))
    await userEvent.click(await screen.findByRole('menuitem', { name: T.borrar }))
    expect(await screen.findByRole('button', { name: T.confirmarBorrado })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.noBorrar })).toBeTruthy()
    expect(p.handleDeleteQuiz).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: T.confirmarBorrado }))
    expect(p.handleDeleteQuiz).toHaveBeenCalledWith(5)
  })
})

describe('«Mis tareas» · LS425 · vacíos', () => {
  it('sin ninguna tarea: dice qué pasa y ofrece «Armar una tarea» (un toque)', () => {
    const setTeacherSection = vi.fn()
    render(<MisTareas panel={panel({ teacherQuizzes: [], setTeacherSection })} />)
    expect(screen.getByText(T.vacio.titulo)).toBeTruthy()
    expect(screen.getByText(T.vacio.detalle)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: PANEL_DOCENTE.tareas.armar }))
    expect(setTeacherSection).toHaveBeenCalledWith('crear')
  })

  it('mientras las tareas no se leyeron no hay vacío (es «cargando»)', () => {
    render(<MisTareas panel={panel({ teacherQuizzes: [], tareasLeidas: false })} />)
    expect(screen.queryByText(T.vacio.titulo)).toBeNull()
    expect(screen.queryByText(T.sinHechas.titulo)).toBeNull()
  })

  it('«Hechas» sin ninguna: dice qué es y ofrece armar una tarea', async () => {
    const setTeacherSection = vi.fn()
    render(<MisTareas panel={panel({ performedQuizzes: [], setTeacherSection })} />)
    await userEvent.click(screen.getByRole('tab', { name: T.hechas(0) }))
    expect(await screen.findByText(T.sinHechas.titulo)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: T.sinHechas.armar }))
    expect(setTeacherSection).toHaveBeenCalledWith('crear')
  })

  it('con el filtro «Tareas» y solo diagnósticos: dice que no hay y ofrece «Ver todas»', async () => {
    const solo = { ...quiz, id: 7, tipo: 'diagnostico' } as unknown as TeacherQuiz
    render(<MisTareas panel={panel({ teacherQuizzes: [solo] })} />)
    await userEvent.click(screen.getByRole('button', { name: T.tipos.tarea }))
    expect(screen.getByText(T.sinDelTipo)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: T.verTodas }))
    expect(screen.queryByText(T.sinDelTipo)).toBeNull()
  })
})

describe('CG6 · «Mandada a…» en Guardadas', () => {
  const con = (mandadas: TeacherQuiz['mandadas']) => render(<MisTareas panel={panel({ teacherQuizzes: [{ ...quiz, mandadas }] })} />)
  const grupo = (id: number, nombre: string, alumnos: number | null = null) => ({ classroomId: id, grupo: nombre, hasta: null, desde: null as string | null, alumnos })

  it('EQB4.3 · mandada (a un grupo o a un alumno) dice «Mandar de nuevo»; vacía o sin dato, el texto de antes', () => {
    con([grupo(1, '3.º B')])
    expect(screen.getByRole('button', { name: /^Mandar de nuevo/ })).toBeTruthy()
    cleanup()
    con([grupo(1, '3.º B', 1)])
    expect(screen.getByRole('button', { name: /^Mandar de nuevo/ })).toBeTruthy()
    cleanup()
    for (const sin of [[], undefined] as TeacherQuiz['mandadas'][]) {
      con(sin)
      expect(screen.queryByRole('button', { name: /^Mandar de nuevo/ })).toBeNull()
      expect(screen.getByRole('button', { name: /^Mandar/ })).toBeTruthy()
      cleanup()
    }
  })

  it('EQB9.7 · «Mandar de nuevo» es principal sólo en la primera tarjeta; las demás van en contorno', () => {
    const mandadas = [grupo(1, '3.º B')]
    render(<MisTareas panel={panel({ teacherQuizzes: [{ ...quiz, id: 1, mandadas }, { ...quiz, id: 2, mandadas }, { ...quiz, id: 3, mandadas }] })} />)
    const botones = screen.getAllByRole('button', { name: /^Mandar de nuevo/ })
    expect(botones).toHaveLength(3)
    const clase = (b: HTMLElement) => b.className
    expect(clase(botones[1])).toBe(clase(botones[2]))
    expect(clase(botones[0])).not.toBe(clase(botones[1]))
    expect(clase(botones[1])).toContain('border')
  })

  it('a todo un grupo, a varios grupos y a tres alumnos: las tres líneas exactas', () => {
    con([grupo(1, '3.º B')])
    expect(screen.getByText('Mandada a 3.º B')).toBeTruthy()
    cleanup()
    con([grupo(1, '3.º B'), grupo(2, '2.º A')])
    expect(screen.getByText('Mandada a 2 grupos: 3.º B, 2.º A')).toBeTruthy()
    cleanup()
    con([grupo(1, '3.º B', 3)])
    expect(screen.getByText('Mandada a 3 alumnos')).toBeTruthy()
  })

  it('EQB29.2 · con el plan de curso leído, «Mandada a 2 cursos»; los nombres no cambian', async () => {
    olvidarLecturas()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ plan: { modalidad: 'curso', alumnos: 12 } }), { status: 200 })))
    try {
      await act(async () => {
        con([grupo(1, '3.º B'), grupo(2, '2.º A')])
      })
      expect(await screen.findByText('Mandada a 2 cursos: 3.º B, 2.º A')).toBeTruthy()
    } finally {
      vi.stubGlobal('fetch', FETCH_POR_DEFECTO)
      olvidarLecturas()
    }
  })

  it('tres grupos nombra los dos primeros y «+1»; el texto va en el color de lectura', () => {
    con([grupo(1, '3.º B'), grupo(2, '2.º A'), grupo(3, '1.º C')])
    const linea = screen.getByText('Mandada a 3 grupos: 3.º B, 2.º A y +1')
    expect(linea.className).toContain('cuerpo-s')
    expect(linea.className).toContain('text-texto')
    expect(linea.className).not.toContain('text-texto-suave')
  })

  it('una tarea que todavía no abre dice «Programada para…»', () => {
    const futuro = new Date(Date.now() + 3 * 86_400_000).toISOString()
    con([{ ...grupo(1, '3.º B'), desde: futuro }])
    expect(screen.getByText(/^Programada para el .*, en 3\.º B$/)).toBeTruthy()
    expect(screen.queryByText(/^Mandada a/)).toBeNull()
  })

  it('nunca mandada, o sin el dato: ninguna línea', () => {
    con([])
    expect(screen.queryByText(/^Mandada a/)).toBeNull()
    cleanup()
    con(undefined)
    expect(screen.queryByText(/^Mandada a/)).toBeNull()
  })
})

describe('EQB26.2 · particular: tarea en la materia sin ningún alumno', () => {
  const con = (mandadas: TeacherQuiz['mandadas']) => render(<MisTareas panel={panel({ teacherQuizzes: [{ ...quiz, mandadas }] })} />)
  const oculto = (total: number, nombres: string[] = []) => ({ classroomId: 1, grupo: 'Matemática', hasta: null as string | null, desde: null as string | null, alumnos: null, oculto: true, total, nombres })

  it('sin alumnos ni invitaciones: «Lista en {materia} · todavía sin alumnos»', () => {
    con([oculto(0)])
    expect(screen.getByText('Lista en Matemática · todavía sin alumnos')).toBeTruthy()
    expect(screen.queryByText(/^Mandada a/)).toBeNull()
  })

  it('con alumnos, o un grupo de curso, como siempre', () => {
    con([oculto(1, ['Lucía'])])
    expect(screen.getByText('Mandada a Lucía')).toBeTruthy()
    cleanup()
    con([{ classroomId: 1, grupo: '3.º B', hasta: null, desde: null, alumnos: null }])
    expect(screen.getByText('Mandada a 3.º B')).toBeTruthy()
  })

  it('programada o cerrada conservan su línea', () => {
    con([{ ...oculto(0), desde: new Date(Date.now() + 3 * 86_400_000).toISOString() }])
    expect(screen.getByText(/^Programada para el .*, en Matemática$/)).toBeTruthy()
    cleanup()
    con([{ ...oculto(0), hasta: new Date(Date.now() - 86_400_000).toISOString() }])
    expect(screen.getByText('Cerrada en Matemática')).toBeTruthy()
  })
})

describe('EQB1.2 · «Ver quién la hizo» en la tarjeta', () => {
  const con = (mandadas: TeacherQuiz['mandadas'], extra: Partial<TeacherQuiz> = {}) => render(<MisTareas panel={panel({ teacherQuizzes: [{ ...quiz, ...extra, mandadas }] })} />)
  const grupo = (id: number) => ({ classroomId: id, grupo: 'Historia', hasta: null, desde: null as string | null, alumnos: 1 as number | null })

  it('una tarea mandada lleva el enlace a la planilla de su grupo, de 44 px', () => {
    con([grupo(7)])
    const enlace = screen.getByRole('link', { name: 'Ver quién la hizo: Primer parcial' })
    expect(enlace.textContent).toBe('Ver quién la hizo')
    expect(enlace.getAttribute('href')).toBe('/teacher/grupos/7?pesta%C3%B1a=tareas&tareaDe=5')
    expect(enlace.className).toContain('min-h-11')
  })

  it('sin mandar, o un borrador, no hay enlace', () => {
    con([])
    expect(screen.queryByRole('link', { name: /Ver quién la hizo/ })).toBeNull()
    cleanup()
    con([grupo(7)], { borrador: true })
    expect(screen.queryByRole('link', { name: /Ver quién la hizo/ })).toBeNull()
  })
})

describe('«Sin terminar (N)» · EQB1.3', () => {
  const borrador = (id: number, title: string) => ({ ...quiz, id, title, borrador: true, selectedTopics: [] }) as unknown as TeacherQuiz
  const lista = { ...quiz, id: 1, title: 'Lista uno', selectedTopics: [] } as unknown as TeacherQuiz
  const con = (extra: Partial<PanelDocente> = {}) => panel({ teacherQuizzes: [borrador(2, 'Borrador A'), lista, borrador(3, 'Borrador B')], ...extra })

  it('los borradores van plegados bajo «Sin terminar (2)» y las listas se ven', () => {
    render(<MisTareas panel={con()} />)
    expect(screen.getByText('Lista uno')).toBeTruthy()
    expect(screen.queryByText(/Borrador A/)).toBeNull()
    const abrir = screen.getByRole('button', { name: T.sinTerminar.abrir(2) })
    expect(abrir.getAttribute('aria-expanded')).toBe('false')
    expect(abrir.textContent).toContain('Sin terminar (2)')
  })

  it('al abrirlos quedan al final, después de las listas', async () => {
    render(<MisTareas panel={con()} />)
    await userEvent.click(screen.getByRole('button', { name: T.sinTerminar.abrir(2) }))
    const titulos = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent ?? '')
    const iLista = titulos.findIndex((t) => t.includes('Lista uno'))
    const iBorrador = titulos.findIndex((t) => t.includes('Borrador A'))
    expect(iLista).toBeGreaterThanOrEqual(0)
    expect(iBorrador).toBeGreaterThan(iLista)
    expect(screen.getByRole('button', { name: T.sinTerminar.cerrar(2) }).getAttribute('aria-expanded')).toBe('true')
  })

  it('sin borradores no hay sección', () => {
    render(<MisTareas panel={panel({ teacherQuizzes: [lista] })} />)
    expect(screen.queryByText(/Sin terminar/)).toBeNull()
  })

  it('«Borrar los borradores» pide confirmación y no borra hasta confirmar; borra solo los borradores', async () => {
    const setTeacherQuizzes = vi.fn()
    FETCH_POR_DEFECTO.mockClear()
    const respuesta = vi.fn((_u: string, _i?: RequestInit) => Promise.resolve(new Response(JSON.stringify({ success: true, ids: [2, 3] }), { status: 200 })))
    vi.stubGlobal('fetch', respuesta)
    render(<MisTareas panel={con({ setTeacherQuizzes })} />)
    await userEvent.click(screen.getByRole('button', { name: T.sinTerminar.borrarTodos }))
    expect(screen.getByText(T.sinTerminar.dialogo.titulo(2))).toBeTruthy()
    expect(respuesta.mock.calls.some(([, i]) => i?.method === 'DELETE')).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: T.sinTerminar.confirmar }))
    await act(async () => {})
    const llamada = respuesta.mock.calls.find(([, i]) => i?.method === 'DELETE')!
    expect(llamada[0]).toBe('/api/teacher/quizzes/borradores')
    expect(setTeacherQuizzes).toHaveBeenCalledWith([lista])
    vi.stubGlobal('fetch', FETCH_POR_DEFECTO)
  })

  it('«No borrar» no llama a nada', async () => {
    const respuesta = vi.fn((_u: string, _i?: RequestInit) => new Promise<Response>(() => {}))
    vi.stubGlobal('fetch', respuesta)
    render(<MisTareas panel={con()} />)
    await userEvent.click(screen.getByRole('button', { name: T.sinTerminar.borrarTodos }))
    await userEvent.click(screen.getByRole('button', { name: T.sinTerminar.noBorrar }))
    expect(respuesta.mock.calls.some(([, i]) => i?.method === 'DELETE')).toBe(false)
    vi.stubGlobal('fetch', FETCH_POR_DEFECTO)
  })
})

describe('«Borrar los borradores» · foco y cuerpo (EQB1.3b)', () => {
  const borrador = (id: number, title: string) => ({ ...quiz, id, title, borrador: true, selectedTopics: [] }) as unknown as TeacherQuiz
  const lista = { ...quiz, id: 1, title: 'Lista uno', selectedTopics: [] } as unknown as TeacherQuiz

  it('manda los ids de los borradores visibles y el foco queda en «Las que armé», no en body', async () => {
    const respuesta = vi.fn((_u: string, _i?: RequestInit) => Promise.resolve(new Response(JSON.stringify({ success: true, ids: [2, 3] }), { status: 200 })))
    vi.stubGlobal('fetch', respuesta)
    const setTeacherQuizzes = vi.fn()
    render(<MisTareas panel={panel({ teacherQuizzes: [borrador(2, 'A'), lista, borrador(3, 'B')], setTeacherQuizzes })} />)
    await userEvent.click(screen.getByRole('button', { name: T.sinTerminar.borrarTodos }))
    await userEvent.click(screen.getByRole('button', { name: T.sinTerminar.confirmar }))
    const borrado = () => respuesta.mock.calls.find(([, i]) => i?.method === 'DELETE')
    await waitFor(() => expect(borrado()).toBeTruthy())
    expect(JSON.parse(String(borrado()![1]!.body))).toEqual({ ids: [2, 3] })
    await waitFor(() => expect(document.activeElement).toBe(screen.getAllByRole('tab')[0]))
    vi.stubGlobal('fetch', FETCH_POR_DEFECTO)
  })
})

describe('EQB7.1b · el historial todavía no llegó', () => {
  it('no muestra «Hechas (0)» ni el vacío de hechas', async () => {
    render(<MisTareas panel={panel({ performedQuizzes: [], historialLeido: false })} />)
    expect(screen.queryByRole('tab', { name: T.hechas(0) })).toBeNull()
    expect(screen.getByRole('tab', { name: T.hechasSinContar })).toBeTruthy()
    expect(screen.queryByText(T.sinHechas.titulo)).toBeNull()
  })
})

describe('Mis tareas · corregir tipos (diálogo bajo demanda)', () => {
  it('el diálogo no está hasta tocar «Corregir», aparece al tocarlo y al cerrarlo el foco vuelve al botón', async () => {
    const marcada = { id: 'q1', type: 'true_false', topic: 't1', topicName: 'Divisibilidad', question: 'Aplicando el criterio, ¿es el número 1.242 divisible por 9?', correctAnswer: true, explanation: '' }
    const conMarcada = { ...quiz, questions: [marcada] } as unknown as TeacherQuiz
    render(<MisTareas panel={panel({ teacherQuizzes: [conMarcada] })} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    // EQB11.2 · La tarjeta explica qué pasa y que se puede mandar igual.
    expect(screen.getByText(/Podés mandar la tarea igual/)).toBeTruthy()
    const boton = screen.getByRole('button', { name: /^Corregir \d+ pregunta/ })
    await userEvent.click(boton)
    expect(await screen.findByText(/Al tocar Aplicar se guarda la tarea/)).toBeTruthy()
    expect(await screen.findByRole('dialog')).toBeTruthy()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })
})

describe('EQB15.2 · `?revisar=` de una tarea que no está', () => {
  beforeEach(() => avisar.mockClear())
  afterEach(() => {
    url.query = ''
    olvidarLecturas()
    vi.stubGlobal('fetch', FETCH_POR_DEFECTO)
    window.history.replaceState(null, '', '/')
  })
  const entrar = (query: string, status: number) => {
    url.query = query
    window.history.replaceState(null, '', `/teacher?${query}`)
    vi.stubGlobal('fetch', vi.fn((u: string) => (u.startsWith('/api/teacher/quizzes/') ? Promise.resolve(new Response('{"error":"x"}', { status })) : new Promise<Response>(() => {}))))
    return render(<MisTareas panel={panel()} />)
  }

  it.each(['seccion=tareas&revisar=999999', 'seccion=tareas&revisar=abc'])('%s: avisa, sigue en Mis tareas y saca el parámetro', async (query) => {
    entrar(query, 404)
    await waitFor(() => expect(avisar).toHaveBeenCalledWith({ title: T.noEncontrada }))
    expect(avisar).toHaveBeenCalledTimes(1)
    expect(window.location.search).toBe('?seccion=tareas')
    expect(screen.getByRole('heading', { level: 1, name: T.titulo })).toBeTruthy()
  })

  it('si la consulta falla (500) no dice que no existe', async () => {
    entrar('seccion=tareas&revisar=999999', 500)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(avisar).not.toHaveBeenCalled()
  })
})

describe('«Mis tareas» · EQB16.2b', () => {
  it('el diálogo de mandar averigua si ya está cuando la tarea llega sin «mandadas» («Seguir revisando», `?revisar=`)', () => {
    render(<MisTareas panel={panel({ sharingQuiz: quiz })} />)
    expect(dialogoDeMandar).toHaveBeenLastCalledWith(expect.objectContaining({ quiz, leerSiYaEsta: true }))
  })
})

describe('EQB17.3 · una tarea cerrada dice «Cerrada en…»', () => {
  const ayer = new Date(Date.now() - 86_400_000).toISOString()
  const manana = new Date(Date.now() + 86_400_000).toISOString()
  const grupo = (id: number, nombre: string, hasta: string | null, alumnos: number | null = null) => ({ classroomId: id, grupo: nombre, hasta, desde: null as string | null, alumnos })
  const linea = (mandadas: TeacherQuiz['mandadas']) => {
    render(<MisTareas panel={panel({ teacherQuizzes: [{ ...quiz, mandadas }] })} />)
    return document.querySelector('[data-mandada-a]')!.textContent
  }

  it.each([
    ['un grupo cerrado', [grupo(1, '2.º A', ayer)], 'Cerrada en 2.º A'],
    ['dos grupos cerrados', [grupo(1, '3.º B', ayer), grupo(2, '2.º A', ayer)], 'Cerrada en 2 grupos: 3.º B, 2.º A'],
    ['tres grupos cerrados', [grupo(1, '3.º B', ayer), grupo(2, '2.º A', ayer), grupo(3, '1.º C', ayer)], 'Cerrada en 3 grupos: 3.º B, 2.º A y +1'],
    ['cerrada, a algunos alumnos', [grupo(1, '3.º B', ayer, 2)], 'Cerrada · mandada a 2 alumnos'],
    ['cerrada, materia de la particular', [{ ...grupo(1, 'Historia', ayer), oculto: true, total: 1, nombres: ['Lucía'] }], 'Cerrada · mandada a Lucía'],
    ['una cerrada y otra abierta', [grupo(1, '3.º B', ayer), grupo(2, '2.º A', manana)], 'Mandada a 2 grupos: 3.º B, 2.º A'],
    ['una cerrada y otra sin límite', [grupo(1, '3.º B', ayer), grupo(2, '2.º A', null)], 'Mandada a 2 grupos: 3.º B, 2.º A'],
    ['todavía abierta', [grupo(1, '3.º B', manana)], 'Mandada a 3.º B'],
  ])('%s', (_caso, mandadas, esperado) => {
    expect(linea(mandadas)).toBe(esperado)
  })
})

describe('EQB19.2 · mandar desde la tarjeta borra las aprobaciones locales', () => {
  const pregunta = (id: string) => ({ id, type: 'multiple_choice', question: `¿${id}?`, options: ['a', 'b'], correctAnswer: 0 }) as unknown as Question
  const sesion = { data: { user: { id: 'docente-a' } }, status: 'authenticated', update: vi.fn() } as unknown as React.ContextType<NonNullable<typeof SessionContext>>
  const guardadas = () => Object.keys(window.localStorage).filter((k) => k.includes('aprobada-')).length

  it('al avisar que la tarea salió, borra las de esa tarea y no las de otra', () => {
    window.localStorage.clear()
    const preguntas = [pregunta('q1'), pregunta('q2')]
    const todas = [...preguntas, pregunta('q9')]
    const { result } = renderHook(() => useAprobadasLocales(todas, ['q1', 'q2', 'q9']), {
      wrapper: ({ children }) => <SessionContext.Provider value={sesion}>{children}</SessionContext.Provider>,
    })
    todas.forEach((p, i) => act(() => result.current.alternar(p, ['q1', 'q2', 'q9'][i])))
    expect(guardadas()).toBe(3)

    const tarea = { ...quiz, questions: preguntas }
    render(
      <SessionContext.Provider value={sesion}>
        <MisTareas panel={panel({ teacherQuizzes: [tarea], sharingQuiz: tarea })} />
      </SessionContext.Provider>,
    )
    // Abrir el diálogo, sin mandar, no borra nada.
    expect(guardadas()).toBe(3)
    act(() => {
      window.dispatchEvent(new Event(EVENTO_TAREA_MANDADA))
    })
    expect(guardadas()).toBe(1)
  })
})

describe('EQB29.3 · borradores', () => {
  const borrador = { ...quiz, id: 9, title: 'A medias', borrador: true } as unknown as TeacherQuiz

  it('H6 · «Las que armé» no cuenta lo que está sin terminar', () => {
    render(<MisTareas panel={panel({ teacherQuizzes: [quiz, borrador] })} />)
    expect(screen.getByRole('tab', { name: T.guardadas(1) })).toBeTruthy()
  })

  it('H11 · «?revisar=» de un borrador sigue la revisión (no abre la de una tarea lista) y se saca de la URL', async () => {
    url.query = 'revisar=9'
    window.history.replaceState(null, '', '/teacher?seccion=tareas&revisar=9')
    const fetchMock = vi.fn((pedido: string) => (pedido.includes('/api/teacher/quizzes/9') ? new Promise<Response>(() => {}) : new Promise<Response>(() => {})))
    vi.stubGlobal('fetch', fetchMock)
    const setRevisandoQuiz = vi.fn()
    render(<MisTareas panel={panel({ teacherQuizzes: [borrador], setRevisandoQuiz })} />)
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/api/teacher/quizzes/9'))).toBe(true))
    expect(setRevisandoQuiz).not.toHaveBeenCalled()
    expect(window.location.search).toBe('?seccion=tareas')
    url.query = ''
    vi.stubGlobal('fetch', FETCH_POR_DEFECTO)
  })
})

describe('EQD7.2 · en varios cursos, mandar desde la URL y el relleno del importador', () => {
  afterEach(() => {
    url.query = ''
    window.history.replaceState(null, '', '/')
  })
  const curso = (classroomId: number, grupo: string, extra: Record<string, unknown> = {}) => ({ classroomId, grupo, hasta: null, desde: null as string | null, alumnos: null, ...extra })

  it('un enlace por curso, con cuántos entregaron y el promedio', () => {
    const mandadas = [curso(9, '2° B', { entregas: { entregaron: 0, de: 3, promedio: null } }), curso(7, '2° A', { entregas: { entregaron: 4, de: 8, promedio: 2.5 } })]
    render(<MisTareas panel={panel({ teacherQuizzes: [{ ...quiz, mandadas }] })} />)
    const enlaces = [...document.querySelectorAll<HTMLAnchorElement>('[data-por-curso] a')]
    expect(enlaces.map((a) => a.getAttribute('href'))).toEqual(['/teacher/grupos/9?pesta%C3%B1a=tareas&tareaDe=5', '/teacher/grupos/7?pesta%C3%B1a=tareas&tareaDe=5'])
    expect(enlaces.map((a) => a.textContent)).toEqual(['2° B', '2° A'])
    const renglones = [...document.querySelectorAll('[data-por-curso] li')].map((li) => [...li.children].map((x) => x.textContent))
    expect(renglones[0]).toEqual(['2° B', 'Entregaron 0 de 3'])
    expect(renglones[1]).toEqual(['2° A', 'Entregaron 4 de 8 · Promedio (mejor intento): 2,5 de 10'])
    expect(enlaces[0].className).toContain('min-h-11')
    expect(document.querySelector('[data-ver-quien-la-hizo]')).toBeNull()
  })

  it('el tema que puso el importador no se muestra', () => {
    render(<MisTareas panel={panel({ teacherQuizzes: [{ ...quiz, selectedTopics: [{ id: 'importada', name: 'Importadas' }] }] })} />)
    expect(screen.queryByText('Importadas')).toBeNull()
  })

  it('`?mandar=5` abre el envío y sale de la URL', async () => {
    url.query = 'seccion=tareas&mandar=5'
    window.history.replaceState(null, '', `/teacher?${url.query}`)
    const setSharingQuiz = vi.fn()
    render(<MisTareas panel={panel({ teacherQuizzes: [quiz], setSharingQuiz })} />)
    await waitFor(() => expect(setSharingQuiz).toHaveBeenCalledWith(quiz))
    expect(window.location.search).toBe('?seccion=tareas')
  })
})

describe('EQD7.2 (revisión) · cada curso dice lo que dice su tarjeta', () => {
  const curso = (classroomId: number, grupo: string, entregas: Record<string, unknown>) => ({ classroomId, grupo, hasta: null, desde: null as string | null, alumnos: null, entregas })

  it('«por corregir» junto al promedio, y sin destinatarios el motivo', () => {
    const mandadas = [
      curso(9, '2° B', { entregaron: 2, de: 3, promedio: 7, porCorregir: 2 }),
      curso(7, '2° A', { entregaron: 0, de: 0, promedio: null, sinDestinatarios: 'nadie' }),
      curso(8, '2° C', { entregaron: 0, de: 0, promedio: null }),
    ]
    render(<MisTareas panel={panel({ teacherQuizzes: [{ ...quiz, mandadas: mandadas as never }] })} />)
    const textos = [...document.querySelectorAll('[data-por-curso] li')].map((li) => [...li.children].map((x) => x.textContent).join(': '))
    expect(textos).toEqual([
      '2° B: Entregaron 2 de 3 · Promedio (mejor intento): 7,0 de 10 · faltan 2 por corregir',
      '2° A: Todavía no hay alumnos en este grupo.',
      '2° C',
    ])
  })
})

describe('EQD8.2 · `?destacar=` del buscador', () => {
  afterEach(() => {
    url.query = ''
    window.history.replaceState(null, '', '/')
  })
  const entrar = (id: number, extra: Partial<PanelDocente> = {}) => {
    url.query = `seccion=tareas&destacar=${id}`
    window.history.replaceState(null, '', `/teacher?${url.query}`)
    Element.prototype.scrollIntoView = vi.fn()
    return render(<MisTareas panel={panel(extra)} />)
  }
  const tarjeta = (id: number) => document.querySelector<HTMLElement>(`[data-tarea-id="${id}"]`)!

  it('lleva el foco a la tarea, la marca y saca los filtros', async () => {
    const setQuizSubjectFilter = vi.fn()
    entrar(5, { teacherQuizzes: [quiz], quizSubjectFilter: 'teacher-3', setQuizSubjectFilter })
    await waitFor(() => expect(document.activeElement).toBe(tarjeta(5)))
    expect(tarjeta(5).hasAttribute('data-destacada')).toBe(true)
    expect(tarjeta(5).className).toContain('data-[destacada]:outline-[3px]')
    expect(setQuizSubjectFilter).toHaveBeenCalledWith('all')
    await waitFor(() => expect(window.location.search).toBe('?seccion=tareas'))
  })

  it('un borrador plegado en «Sin terminar» se abre', async () => {
    entrar(8, { teacherQuizzes: [quiz, { ...quiz, id: 8, borrador: true }] })
    await waitFor(() => expect(document.activeElement).toBe(tarjeta(8)))
  })

  it('si ya no está, queda la lista', () => {
    entrar(99, { teacherQuizzes: [quiz] })
    expect(tarjeta(5)).toBeTruthy()
    expect(document.querySelector('[data-destacada]')).toBeNull()
  })
})

/**
 * EQD8.2 · Como el router de Next: recién en un efecto suyo (después de los de la pantalla) se entera de los
 * `replaceState`, y navegar a la dirección que ya cree tener no le cambia nada a la pantalla.
 */
describe('EQD8.2 · volver a buscar la misma tarea', () => {
  let navegar: (query: string) => void
  let restaurar = () => {}
  function Router({ pantalla }: { pantalla: () => React.ReactNode }) {
    const [query, setQuery] = useState(window.location.search.slice(1))
    url.query = query
    useEffect(() => {
      const original = window.history.replaceState.bind(window.history)
      window.history.replaceState = (...args) => {
        original(...args)
        setQuery(window.location.search.slice(1))
      }
      navegar = (q) => {
        original(null, '', `/teacher?${q}`)
        setQuery(q)
      }
      restaurar = () => {
        window.history.replaceState = original
      }
      return restaurar
    }, [])
    return pantalla()
  }
  afterEach(() => {
    restaurar()
    url.query = ''
    window.history.replaceState(null, '', '/')
  })
  const entrar = (destacar: number, extra: Record<string, unknown> = {}) => {
    window.history.replaceState(null, '', `/teacher?seccion=tareas&destacar=${destacar}`)
    Element.prototype.scrollIntoView = vi.fn()
    const fijo = panel({ teacherQuizzes: [quiz], tareasAlDia: true, quizSubjectFilter: 'all', ...extra } as Partial<PanelDocente>)
    render(<Router pantalla={() => <MisTareas panel={fijo} />} />)
  }
  const tarjeta = () => document.querySelector<HTMLElement>('[data-tarea-id="5"]')

  it('desde «Las que probé yo» vuelve a su pestaña, la enfoca y limpia la dirección', async () => {
    const usuario = userEvent.setup()
    entrar(5)
    await waitFor(() => expect(window.location.search).toBe('?seccion=tareas'))
    await usuario.click(screen.getByRole('tab', { name: /probé/ }))
    expect(tarjeta()).toBeNull()
    act(() => navegar('seccion=tareas&destacar=5'))
    await waitFor(() => expect(document.activeElement).toBe(tarjeta()))
    expect(tarjeta()!.hasAttribute('data-destacada')).toBe(true)
    await waitFor(() => expect(window.location.search).toBe('?seccion=tareas'))
  })

  it('si la tarea no existe, el parámetro sale de la dirección', async () => {
    entrar(99)
    await waitFor(() => expect(window.location.search).toBe('?seccion=tareas'))
  })

  it.each([
    ['la lista todavía no es la de «Todas»', { tareasAlDia: false }],
    ['queda un filtro puesto', { quizSubjectFilter: 'teacher-3' }],
  ])('si %s, el pedido espera', async (_, extra) => {
    entrar(99, extra)
    await dejarPasar(20)
    expect(window.location.search).toContain('destacar=99')
  })
})

describe('C496 · una tarea ya mandada se edita', () => {
  it('el menú dice «Editar preguntas», no «Revisá y aprobá»', async () => {
    const mandada = { ...quiz, mandadas: [{ classroomId: 1, grupo: '3.° A', hasta: null, alumnos: 20, desde: null }] } as unknown as TeacherQuiz
    render(<MisTareas panel={panel({ teacherQuizzes: [mandada] })} />)
    await userEvent.click(screen.getByRole('button', { name: T.masAria('Primer parcial') }))
    expect(await screen.findByRole('menuitem', { name: 'Editar preguntas' })).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: T.revisar })).toBeNull()
  })

  it('sin mandar sigue «Revisá y aprobá»', async () => {
    render(<MisTareas panel={panel()} />)
    await userEvent.click(screen.getByRole('button', { name: T.masAria('Primer parcial') }))
    expect(await screen.findByRole('menuitem', { name: T.revisar })).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: 'Editar preguntas' })).toBeNull()
  })
})

describe('«Mis tareas» · L43 · C554 · el foco al cerrar «Borrar tarea»', () => {
  async function abrirDesdeMas() {
    const usuario = userEvent.setup({ delay: null })
    await usuario.click(screen.getByRole('button', { name: T.masAria('Primer parcial') }))
    await usuario.click(await screen.findByRole('menuitem', { name: T.borrar }))
    await screen.findByRole('alertdialog')
    return usuario
  }

  it('con «No borrar» o Escape, vuelve al botón «Más»', async () => {
    render(<MisTareas panel={panel()} />)
    let usuario = await abrirDesdeMas()
    await usuario.click(screen.getByRole('button', { name: T.noBorrar }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: T.masAria('Primer parcial') })))
    usuario = await abrirDesdeMas()
    await usuario.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: T.masAria('Primer parcial') })))
  })

  it('al confirmar, la tarjeta se va: el foco queda en «Las que armé»', async () => {
    render(<MisTareas panel={panel()} />)
    const usuario = await abrirDesdeMas()
    await usuario.click(screen.getByRole('button', { name: T.confirmarBorrado }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('tab', { name: T.guardadas(1) })))
  })
})

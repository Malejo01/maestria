// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

import { EstaSemana } from './esta-semana'
import { FichaAlumno } from './ficha-alumno'
import { TareasDelGrupo } from './grupo/tareas-del-grupo'
import type { LecturaDeLaSemana } from './use-esta-semana'
import { linkParaRecordar } from '@/lib/compartir-tarea'
import { olvidarLecturas } from '@/lib/pedir-json'
import { CURSO_DEL_INSTITUTO, ESTA_SEMANA, MENSAJES_WHATSAPP } from '@/lib/textos'
import type { FichaInicial } from '@/lib/ficha-inicial-server'

/** L59 (K9): los recordatorios por WhatsApp de un grupo de un curso del instituto no llevan `/aula/<código>`. */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher',
}))
vi.mock('@/components/share-quiz-dialog', () => ({ ShareQuizDialog: () => null }))
vi.mock('./grupo/planilla-de-tarea', () => ({ PlanillaDeTarea: () => null }))
vi.mock('./grupo/quien-falta', () => ({
  QuienFalta: (p: { recordatorio?: { link: string } }) => <span data-recordatorio={p.recordatorio?.link ?? ''} />,
}))

const CODIGO = 'ABC234'
function servidor(codigos: string[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/teacher/grupos-del-curso') return new Response(JSON.stringify({ codigos }), { status: 200 })
      return new Response('{}', { status: 404 })
    }),
  )
}
afterEach(async () => {
  cleanup()
  olvidarLecturas()
  await new Promise<void>((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
})

const mensajes = () =>
  [...document.querySelectorAll<HTMLAnchorElement>('a[href^="https://wa.me/"]')].map((a) => decodeURIComponent(a.href)).join('\n')
const linkDeTarea = (id: number) => `${window.location.origin}/aulas?tarea=${id}`
const k9 = () => screen.findByText(CURSO_DEL_INSTITUTO.mandarElLinkDelCurso)

describe('K9 · el link que se recuerda', () => {
  const datos = { codigo: CODIGO, asignacionId: 7 }
  it('común: el del código; de un curso: el de la tarea, o ninguno si no hay asignación', () => {
    expect(linkParaRecordar('https://x.test', { ...datos, delCurso: false })).toBe('https://x.test/aula/ABC234')
    expect(linkParaRecordar('https://x.test', { ...datos, delCurso: true })).toBe('https://x.test/aulas?tarea=7')
    expect(linkParaRecordar('https://x.test', { codigo: CODIGO, delCurso: true })).toBeNull()
  })
})

const fila = { intentos: 0, ejercicios: 0, correctas: 0, calificadas: 0, temaMasFlojo: null, practico: false, activo: false, porcentajePractica: null, notaDeTareas: null }
const semana = (ultima: object | null, cursos: object[] = []) =>
  ({
    datos: {
      resumen: { total: 1, practicaron: 0, nadie: true, frase: 'Frase', filas: [{ ...fila, nombre: 'Ana', ...(cursos.length ? { soloParticular: false } : {}) }] },
      ultimaTarea: ultima,
      cursos,
      programaPendiente: null,
      examenes: [],
    },
    fallo: false,
    leer: async () => {},
  }) as unknown as LecturaDeLaSemana
const ultima = { materia: 'Matemática', temas: ['Fracciones'], codigo: CODIGO, asignacionId: 7, hasta: null, alumnos: [{ nombre: 'Ana' }] }
const curso = { grupoId: 4, nombre: '3.º B', materia: 'Matemática', entregaron: 0, noEntregaron: 1, faltan: ['Ana'], tarea: { id: 8, titulo: 'Fracciones', materia: 'Matemática', temas: [], codigo: CODIGO, hasta: null } }

describe('K9 · «Esta semana»', () => {
  it('curso del instituto: la última tarea va con su link y sin «no necesitás cuenta»', async () => {
    servidor([CODIGO])
    render(<EstaSemana lectura={semana(ultima)} />)
    await waitFor(() => expect(mensajes()).toContain(linkDeTarea(7)))
    expect(mensajes()).not.toContain('/aula/ABC234')
    expect(mensajes()).not.toContain('no necesitás cuenta')
    expect(mensajes()).toContain(CURSO_DEL_INSTITUTO.porLaTarea.pie)
  })
  it('curso del instituto sin asignación: la línea de K9 y nada para mandar', async () => {
    servidor([CODIGO])
    render(<EstaSemana lectura={semana({ ...ultima, asignacionId: undefined })} />)
    expect(await k9()).toBeTruthy()
    expect(mensajes()).toBe('')
    expect(screen.queryByRole('button', { name: ESTA_SEMANA.recordar })).toBeNull()
  })
  it('«Recordarles» del curso: el link de la tarea', async () => {
    servidor([CODIGO])
    render(<EstaSemana lectura={semana(null, [curso])} />)
    await waitFor(() => expect(mensajes()).toContain(linkDeTarea(8)))
    expect(mensajes()).not.toContain('/aula/ABC234')
  })
  it('grupo común: como siempre', async () => {
    servidor([])
    render(<EstaSemana lectura={semana(ultima)} />)
    await waitFor(() => expect(mensajes()).toContain('/aula/ABC234'))
    expect(mensajes()).toContain('no necesitás cuenta')
  })
})

const ficha = (pendiente: object) =>
  ({
    ficha: {
      userId: 'alu-1', nombre: 'Ana', contexto: '', sinCuenta: false, materias: [{ id: 31, nombre: 'Física' }],
      ultimaVez: null, temas: [], intentos: [], errores: [], grupoParaMarcar: 3, grupos: [3],
      tareaPendiente: { tarea: 'Vectores', hasta: null, codigo: CODIGO, classroomId: 3, ...pendiente },
      poblaciones: { tareas: { cantidad: 0, entregadas: 0, nota: null }, practica: { ejercicios: 0, aciertos: 0, mejora: null }, diagnosticos: { intentos: 0 } },
      temaQueMejoro: null,
    },
    hayLa051: false, grupos: [], ahora: '2026-12-08T10:00:00.000Z',
  }) as unknown as FichaInicial
const recordarle = () => screen.queryByRole('link', { name: new RegExp(`^${MENSAJES_WHATSAPP.botones.recordarle}`) })

describe('K9 · «Recordarle» de la ficha', () => {
  it('curso del instituto: el link de la tarea', async () => {
    servidor([CODIGO])
    render(<FichaAlumno userId="alu-1" inicial={ficha({ asignacionId: 9 })} />)
    await waitFor(() => expect(mensajes()).toContain(linkDeTarea(9)))
    expect(mensajes()).not.toContain('/aula/ABC234')
  })
  it('curso del instituto sin asignación: la línea de K9', async () => {
    servidor([CODIGO])
    render(<FichaAlumno userId="alu-1" inicial={ficha({})} />)
    expect(await k9()).toBeTruthy()
    expect(recordarle()).toBeNull()
  })
  it('grupo común: como siempre', async () => {
    servidor([])
    render(<FichaAlumno userId="alu-1" inicial={ficha({ asignacionId: 9 })} />)
    await waitFor(() => expect(mensajes()).toContain('/aula/ABC234'))
  })
})

const tarea = { id: 11, title: 'Vectores', questionCount: 5, opensAt: null, dueAt: null, maxAttempts: null, submittedCount: 0, pendingCount: 2, attemptCount: 0, averageScore: null }
const delGrupo = () => document.querySelector('[data-recordatorio]')?.getAttribute('data-recordatorio')

describe('K9 · las tareas del grupo', () => {
  it('curso del instituto: el recordatorio lleva el link de la tarea', async () => {
    servidor([CODIGO])
    render(<TareasDelGrupo grupoId={4} codigo={CODIGO} tareas={[tarea as never]} alCambiar={() => {}} />)
    await waitFor(() => expect(delGrupo()).toBe(linkDeTarea(11)))
  })
  it('grupo común: el del código', async () => {
    servidor([])
    render(<TareasDelGrupo grupoId={4} codigo={CODIGO} tareas={[tarea as never]} alCambiar={() => {}} />)
    await waitFor(() => expect(delGrupo()).toBe(`${window.location.origin}/aula/${CODIGO}`))
  })
})

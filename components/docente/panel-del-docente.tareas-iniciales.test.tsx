// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'

// EQB9.1 · Mis tareas llega dibujada desde el servidor: las tareas entran por props, el store no se escribe en el servidor,
// el primer render (servidor y navegador) es el mismo y al montar no se pide /api/teacher/quizzes.

const url = vi.hoisted(() => ({ q: 'seccion=tareas' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(url.q),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { role: 'DOCENTE' } }, status: 'authenticated' }),
}))
// `dynamic` sin `ssr: false` dibuja el componente real en el servidor; el resto de lo perezoso del panel queda afuera.
const real = vi.hoisted(() => ({ MisTareas: null as null | ((p: Record<string, unknown>) => unknown) }))
vi.mock('next/dynamic', () => ({
  default: (cargar: () => Promise<unknown>) => (props: Record<string, unknown>) => (String(cargar).includes('mis-tareas') && real.MisTareas ? real.MisTareas(props) : null),
}))
vi.mock('@/hooks/use-generar-en-vivo', () => ({ useGenerarEnVivo: () => ({}) }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))
vi.mock('@/components/docente/materia-de-ejemplo', () => ({ AvisoDeEjemplo: () => null, EVENTO_EJEMPLO: 'ejemplo' }))
vi.mock('@/components/docente/primeros-pasos', () => ({ PrimerosPasos: () => null }))
vi.mock('@/components/docente/demo-guiada', () => ({ AccionesDeLaDemo: () => null, DemoGuiada: () => null }))
vi.mock('@/components/docente/aviso-de-prueba', () => ({ AvisoDePrueba: () => null }))
vi.mock('@/components/docente/estado-del-plan', () => ({ EstadoDelPlan: () => null }))
vi.mock('@/components/docente/contador-del-plan', () => ({ ContadorDelPlan: () => null }))
vi.mock('@/components/docente/use-plan-docente', () => ({ usePlanDocente: () => ({ datos: null, recargar: () => {}, cargado: false }) }))
vi.mock('@/components/docente/use-esta-semana', () => ({ useEstaSemana: () => ({ datos: null, fallo: false }) }))

import { PanelDelDocente } from './panel-del-docente'
import { MisTareas } from './mis-tareas'
import { usePanelDocente } from './use-panel-docente'
import { useAppStore } from '@/lib/store'
import { olvidarLecturas } from '@/lib/pedir-json'
import { dejarPasar } from '@/tests/lib/turnos'

const fila = (id: number, titulo: string, extra: Record<string, unknown> = {}) => ({
  id,
  user_id: 'doc',
  teacher_program_id: 1,
  title: titulo,
  subject_name: 'Economía',
  mode: 'mixto',
  status: 'saved',
  selected_topics: [{ id: 't1', name: 'Oferta' }],
  question_count: 8,
  questions: [],
  created_at: '2026-12-01T10:00:00.000Z',
  updated_at: '2026-12-01T10:00:00.000Z',
  tipo: 'tarea',
  borrador: null,
  mandadas: [],
  ...extra,
})

real.MisTareas = MisTareas as unknown as typeof real.MisTareas

const pedidos: string[] = []
beforeEach(() => {
  url.q = 'seccion=tareas'
  pedidos.length = 0
  olvidarLecturas()
  useAppStore.setState({ teacherQuizzes: [], teacherSection: 'materias', teacherPrograms: [], userProfile: null })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (entrada: string) => {
      pedidos.push(String(entrada))
      if (String(entrada).startsWith('/api/teacher/quizzes')) return new Response(JSON.stringify({ quizzes: [fila(9, 'Pedida al navegador')] }))
      if (String(entrada).startsWith('/api/teacher/programs')) return new Response(JSON.stringify({ programs: [] }))
      return new Response('{}')
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const deQuizzes = () => pedidos.filter((u) => u.startsWith('/api/teacher/quizzes'))

describe('EQB9.1 · el HTML del servidor trae la lista', () => {
  it('con seccion=tareas y tareas iniciales, el primer renderToString trae el título de la primera tarea (y no el esqueleto)', () => {
    const html = renderToString(<PanelDelDocente tareasIniciales={[fila(1, 'Primer parcial de Economía'), fila(2, 'Segundo parcial')]} />)
    expect(html).toContain('Primer parcial de Economía')
    expect(html).toContain('Segundo parcial')
    expect(html).not.toContain('aria-busy')
  })

  it('el store no se escribe en el servidor', () => {
    renderToString(<PanelDelDocente tareasIniciales={[fila(1, 'Primer parcial')]} />)
    expect(useAppStore.getState().teacherQuizzes).toEqual([])
    expect(useAppStore.getState().teacherSection).toBe('materias')
  })

  it('con dos docentes seguidas en el mismo proceso, ninguna ve las tareas de la otra', () => {
    const deAna = renderToString(<PanelDelDocente tareasIniciales={[fila(1, 'Tarea privada de Ana')]} />)
    const deBea = renderToString(<PanelDelDocente tareasIniciales={[fila(2, 'Tarea de Bea')]} />)
    expect(deAna).toContain('Tarea privada de Ana')
    expect(deBea).toContain('Tarea de Bea')
    expect(deBea).not.toContain('Tarea privada de Ana')
    // Una tercera render sin lectura (falló o pasó el tope) no hereda nada de las anteriores.
    const sinLectura = renderToString(<PanelDelDocente />)
    expect(sinLectura).not.toContain('Tarea de Bea')
    expect(sinLectura).not.toContain('Tarea privada de Ana')
  })

  it('EQB9.1b · «Programada para…» se decide con la hora del servidor que llega por props', () => {
    const mandada = [{ classroomId: 3, grupo: '3.º B', alumnos: null, desde: '2026-12-25T11:00:00.000Z' }]
    const antes = renderToString(<PanelDelDocente ahoraDelServidor="2026-12-20T10:00:00.000Z" tareasIniciales={[fila(1, 'Con fecha', { mandadas: mandada })]} />)
    const despues = renderToString(<PanelDelDocente ahoraDelServidor="2026-12-26T10:00:00.000Z" tareasIniciales={[fila(1, 'Con fecha', { mandadas: mandada })]} />)
    expect(antes).toContain('Programada para')
    expect(despues).not.toContain('Programada para')
  })

  it('sin tareas iniciales (falló la lectura o pasó el tope) el servidor dibuja el esqueleto de siempre', () => {
    const html = renderToString(<PanelDelDocente />)
    expect(html).not.toContain('Primer parcial')
  })
})

describe('EQB9.1 · hidratación', () => {
  it('hidrata sin avisos, conserva la lista y no pide /api/teacher/quizzes al montar', async () => {
    const errores = vi.spyOn(console, 'error').mockImplementation(() => {})
    const avisos = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const tareas = [fila(1, 'Primer parcial de Economía'), fila(2, 'Segundo parcial')]
    const html = renderToString(<PanelDelDocente tareasIniciales={tareas} />)
    expect(useAppStore.getState().teacherQuizzes).toEqual([])

    const contenedor = document.createElement('div')
    contenedor.innerHTML = html
    document.body.appendChild(contenedor)
    const recuperables = vi.fn()
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    let raiz!: ReturnType<typeof hydrateRoot>
    await act(async () => {
      raiz = hydrateRoot(contenedor, <PanelDelDocente tareasIniciales={tareas} />, { onRecoverableError: recuperables })
    })
    await act(async () => {
      await dejarPasar(30)
    })

    expect(recuperables).not.toHaveBeenCalled()
    expect(errores).not.toHaveBeenCalled()
    expect(avisos).not.toHaveBeenCalled()
    expect(contenedor.textContent).toContain('Primer parcial de Economía')
    // El store tomó la lista y la sección de la URL antes de pintar.
    expect(useAppStore.getState().teacherQuizzes.map((q) => q.title)).toEqual(['Primer parcial de Economía', 'Segundo parcial'])
    expect(useAppStore.getState().teacherSection).toBe('cuestionarios')
    expect(deQuizzes()).toEqual([])
    act(() => raiz.unmount())
    contenedor.remove()
  })
})

describe('EQB9.1 · el hook no repite lo que ya llegó', () => {
  it('con tareas iniciales no hay fetch a /api/teacher/quizzes al montar; con los filtros cambiados sí, y vuelve a pedir', async () => {
    const { result } = renderHook(() => usePanelDocente({ tareasIniciales: [fila(1, 'Del servidor')] }))
    await act(async () => {
      await dejarPasar(30)
    })
    expect(deQuizzes()).toEqual([])
    expect(result.current.tareasLeidas).toBe(true)
    expect(result.current.teacherQuizzes.map((q) => q.title)).toEqual(['Del servidor'])

    // Cambia un filtro (la consulta ya no es la del servidor): se pide.
    act(() => {
      result.current.setTeacherProgramFilters({ mode: 'practico' })
    })
    await waitFor(() => expect(deQuizzes()).toEqual(['/api/teacher/quizzes?mode=practico&resumen=1&mandadas=1']))
    await waitFor(() => expect(result.current.teacherQuizzes.map((q) => q.title)).toEqual(['Pedida al navegador']))

    // Volver a la consulta por defecto tampoco reusa lo de antes: se pide de nuevo.
    act(() => {
      result.current.setTeacherProgramFilters({ mode: '' })
    })
    await waitFor(() => expect(deQuizzes()).toHaveLength(2))
  })

  it('sin tareas iniciales (falló la lectura del servidor o pasó el tope) el cliente pide como antes', async () => {
    renderHook(() => usePanelDocente())
    await waitFor(() => expect(deQuizzes()).toEqual(['/api/teacher/quizzes?resumen=1&mandadas=1']))
  })

  it('con tareas iniciales vacías tampoco se pide: «no hay tareas» ya es un dato leído', async () => {
    const { result } = renderHook(() => usePanelDocente({ tareasIniciales: [] }))
    await act(async () => {
      await dejarPasar(30)
    })
    expect(deQuizzes()).toEqual([])
    expect(result.current.tareasLeidas).toBe(true)
  })
})

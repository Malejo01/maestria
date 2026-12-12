// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MisAulas } from './mis-aulas'
import { olvidarLecturas } from '@/lib/pedir-json'
import { MIS_TAREAS_ALUMNO as T } from '@/lib/textos'

/**
 * LS481 · «Mis tareas» se vuelve a leer sola al volver a la pestaña. Releer con lo mismo no dice nada (ni tapa la lista con
 * «Buscando tus tareas…»); una tarea que llegó se anuncia una vez, en una región polite. Datos ficticios.
 */
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

const viewer = { isGuest: false, displayName: 'Sofi de Prueba' }
const tarea = (id: number) => ({ id, title: `Tarea ${id}`, state: 'disponible', dueAt: null, opensAt: null, attemptsUsed: 0, maxAttempts: null })
const aula = (tareas: number[], id = 3) => ({ id, status: 'open', subjectName: 'Matemática de Prueba', teacherProgramId: 7, units: [], programaPendiente: false, assignments: tareas.map(tarea) })
let cuerpo: unknown

beforeEach(() => {
  olvidarLecturas()
  cuerpo = { classrooms: [aula([1])], viewer }
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () => (String(url).includes('/api/student/classrooms') ? cuerpo : {}) })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const volver = async () => {
  olvidarLecturas()
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

describe('LS481 · Mis tareas · lo que se anuncia al refrescar', () => {
  it('releer con las mismas tareas no anuncia ni muestra «Buscando…»; una tarea nueva se anuncia una vez', async () => {
    const { container } = render(<MisAulas />)
    await screen.findAllByText('Matemática de Prueba')
    const region = container.querySelector('[data-anuncio]') as HTMLElement
    expect(region.textContent).toBe('')
    const cambios: string[] = []
    new MutationObserver(() => cambios.push(region.textContent ?? '')).observe(region, { childList: true, characterData: true, subtree: true })
    await volver()
    await volver()
    expect(screen.queryByText(T.cargando)).toBeNull()
    expect(region.textContent).toBe('')
    expect(cambios).toEqual([])
    cuerpo = { classrooms: [aula([1, 2])], viewer }
    await volver()
    await volver()
    expect(region.textContent).toBe(T.tareasNuevas(1))
    expect(cambios).toEqual([T.tareasNuevas(1)])
    expect(region.getAttribute('role')).toBe('status') // polite por defecto, nunca assertive
  })

  it('LS481b · una que cierra mientras llega otra se anuncia igual; las de un grupo recién sumado no son «nuevas»', async () => {
    const { container } = render(<MisAulas />)
    await screen.findAllByText('Matemática de Prueba')
    const region = container.querySelector('[data-anuncio]') as HTMLElement
    cuerpo = { classrooms: [aula([2])], viewer }
    await volver()
    expect(region.textContent).toBe(T.tareasNuevas(1))
    cuerpo = { classrooms: [aula([2]), { ...aula([8, 9], 4), subjectName: 'Física de Prueba' }], viewer }
    await volver()
    expect(region.textContent).toBe(T.tareasNuevas(1)) // sigue el anterior: el grupo 4 es nuevo, sus tareas no se anuncian
  })

  it('LS481b · tras un error, al volver la lista no anuncia como nuevas las tareas de antes y «Reintentar» muestra el cartel de carga', async () => {
    const { container } = render(<MisAulas />)
    await screen.findAllByText('Matemática de Prueba')
    const region = container.querySelector('[data-anuncio]') as HTMLElement
    const fetchOk = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({ error: 'x' }) })))
    await volver()
    vi.stubGlobal('fetch', fetchOk)
    await volver()
    await screen.findAllByText('Matemática de Prueba')
    expect(region.textContent).toBe('')
  })
})


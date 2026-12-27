// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MisAulas, type AulasIniciales } from './mis-aulas'
import { olvidarLecturas } from '@/lib/pedir-json'
import { MIS_TAREAS_ALUMNO as T } from '@/lib/textos'
import type { StudentAssignment, StudentClassroom } from '@/lib/types'

/** EQD3.3 · Más de 5 tareas cerradas se pliegan en Mis tareas. */
const parametros = vi.hoisted(() => ({ actuales: '' }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(parametros.actuales), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))

const tarea = (id: number, extra: Partial<StudentAssignment> = {}) =>
  ({ id, title: `Tarea ${id}`, questionCount: 5, state: 'vencida', dueAt: '2026-11-01T12:00:00.000Z', opensAt: null, attemptsUsed: 0, maxAttempts: 1, bestScore: null, createdAt: '2026-10-01T12:00:00.000Z', ...extra }) as StudentAssignment

const inicial = (assignments: StudentAssignment[]) =>
  ({
    viewer: { id: 'alumna-1', isGuest: false, displayName: 'Sofi de Prueba' },
    classrooms: [{ id: 1, status: 'open', subjectName: 'Matemática de Prueba', teacherName: 'Irina', teacherProgramId: 1, units: [], unidadesDePractica: [], programaPendiente: false, assignments } as unknown as StudentClassroom],
  }) as AulasIniciales

const cerradas = (n: number, extra: (id: number) => Partial<StudentAssignment> = () => ({})) => Array.from({ length: n }, (_, i) => tarea(i + 1, extra(i + 1)))
const abierta = tarea(100, { state: 'disponible', dueAt: null, title: 'La abierta' })

let sinLeer: number[] = []
const pedidos: string[] = []
const plegado = () => document.querySelector<HTMLDetailsElement>('details[data-cerradas]')

beforeEach(() => {
  olvidarLecturas()
  parametros.actuales = ''
  sinLeer = []
  pedidos.length = 0
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: unknown) => {
      pedidos.push(String(url))
      const avisos = sinLeer.map((id) => ({ tipo: 'tareaCorregida', clave: `tareaCorregida|${id}|x`, titulo: 't', detalle: 'd', href: `/history?intento=${id}`, fecha: '2026-12-27T09:00:00.000Z', noLeido: true }))
      return new Response(JSON.stringify(String(url) === '/api/avisos' ? { avisos, vistoEl: null, puedeMarcar: true } : {}), { status: 200 })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('MisAulas · las tareas cerradas (EQD3.3)', () => {
  it('con 5 o menos no se pliega nada ni se pide nada de más', async () => {
    render(<MisAulas inicial={inicial([abierta, ...cerradas(5)])} />)
    await waitFor(() => expect(screen.getByText('Tarea 5')).toBeTruthy())
    expect(plegado()).toBeNull()
    expect(pedidos).not.toContain('/api/avisos')
  })

  it('con 6 se pliegan, cerrado al entrar; lo que se puede hacer queda afuera', () => {
    render(<MisAulas inicial={inicial([abierta, ...cerradas(6)])} />)
    expect(plegado()?.open).toBe(false)
    expect(plegado()?.querySelector('summary')?.textContent).toContain(T.verCerradas(6))
    expect(plegado()?.querySelectorAll('li')).toHaveLength(6)
    expect(plegado()?.textContent).not.toContain('La abierta')
    expect(plegado()?.textContent).not.toContain(T.cerradasConResultado)
  })

  it('con `?tarea=` de una de adentro se abre y el foco llega', async () => {
    parametros.actuales = 'tarea=3'
    render(<MisAulas inicial={inicial([abierta, ...cerradas(6)])} />)
    await waitFor(() => expect(document.activeElement?.id).toBe('tarea-3'))
    expect(plegado()?.open).toBe(true)
  })

  it('con `?tarea=` de una de afuera no se abre', async () => {
    parametros.actuales = 'tarea=100'
    render(<MisAulas inicial={inicial([abierta, ...cerradas(6)])} />)
    await waitFor(() => expect(document.getElementById('tarea-100')?.hasAttribute('data-destacada')).toBe(true))
    expect(plegado()?.open).toBe(false)
  })

  it('si adentro hay resultados para ver, se dice sin abrir', () => {
    render(<MisAulas inicial={inicial(cerradas(6, (id) => (id === 2 ? { ultimoIntentoId: '41', attemptsUsed: 1 } : {})))} />)
    expect(plegado()?.querySelector('summary')?.textContent).toContain(T.cerradasConResultado)
  })

  it('y si hay una corrección sin leer, se nota', async () => {
    sinLeer = [41]
    render(<MisAulas inicial={inicial(cerradas(6, (id) => (id === 2 ? { ultimoIntentoId: '41', attemptsUsed: 1 } : {})))} />)
    await waitFor(() => expect(plegado()?.querySelector('summary')?.textContent).toContain(T.cerradasConCorreccion(1)))
    expect(plegado()?.open).toBe(false)
  })

  it('una corrección ya leída o de otra tarea no se anuncia', async () => {
    sinLeer = [99]
    render(<MisAulas inicial={inicial(cerradas(6, (id) => (id === 2 ? { ultimoIntentoId: '41', attemptsUsed: 1 } : {})))} />)
    await waitFor(() => expect(pedidos).toContain('/api/avisos'))
    expect(plegado()?.querySelector('summary')?.textContent).not.toContain(T.cerradasConCorreccion(1))
  })
})

describe('MisAulas · lo recién hecho no se pliega (EQD4.3)', () => {
  const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString()
  const afuera = () => [...document.querySelectorAll('li [id^="tarea-"], li[id^="tarea-"]')].filter((el) => !el.closest('details')).map((el) => el.id)

  it('la que se acaba de hacer y la que venció hoy quedan a la vista; las demás, plegadas', () => {
    const lista = cerradas(8, (id) =>
      id === 7 ? { state: 'sin_intentos', dueAt: null, attemptsUsed: 1, ultimoIntentoId: '70', ultimoIntentoEl: hace(0.1) } : id === 8 ? { dueAt: hace(20) } : {},
    )
    render(<MisAulas inicial={inicial(lista)} />)
    expect(afuera().sort()).toEqual(['tarea-7', 'tarea-8'])
    expect(plegado()?.querySelector('summary')?.textContent).toContain(T.verCerradas(6))
  })

  it('pasadas las 24 horas se pliega con las demás', () => {
    render(<MisAulas inicial={inicial(cerradas(6, (id) => (id === 6 ? { attemptsUsed: 1, ultimoIntentoEl: hace(25), dueAt: hace(30) } : {})))} />)
    expect(afuera()).toEqual([])
  })

  it('una corrección sin leer de un intento anterior al último también se dice', async () => {
    sinLeer = [40]
    render(<MisAulas inicial={inicial(cerradas(6, (id) => (id === 2 ? { ultimoIntentoId: '41', intentosIds: ['41', '40'], attemptsUsed: 2 } : {})))} />)
    await waitFor(() => expect(plegado()?.querySelector('summary')?.textContent).toContain(T.cerradasConCorreccion(1)))
  })
})

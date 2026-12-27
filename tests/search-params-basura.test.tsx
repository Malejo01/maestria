/**
 * LS360 · Los parámetros de búsqueda (`?invitacion=`, `?grupo=`, `?pago=`, `?volver=`, `?programId=`, `?antesDe=`, `?indice=`) con
 * basura (letras, NaN, negativo, fuera de int4, repetidos como array) se ignoran o dan 400/404, como en las rutas hermanas:
 * nunca un 500 ni un `NaN` hacia la consulta.
 */
import { sinFragmentos } from '@/tests/ayudas/texto-de-consulta'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  docente: { id: 'd1', email: 'd@ejemplo.test' } as { id: string; email: string } | null,
  viewer: { id: 'u1', isGuest: false } as { id: string; isGuest: boolean } | null,
  sql: vi.fn(async (..._a: unknown[]): Promise<unknown[]> => []),
  leerPago: vi.fn(async (): Promise<unknown> => null),
  cuestionarioPropio: vi.fn(async (): Promise<unknown> => null),
  borrarValoracion: vi.fn(async (): Promise<unknown> => undefined),
}))

class NoEncontrado extends Error {}
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new NoEncontrado('NEXT_NOT_FOUND')
  },
  redirect: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer, getTeacherViewer: async () => m.docente }))
vi.mock('@/lib/db', () => ({ sql: (...a: unknown[]) => m.sql(...a) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/a-reforzar-alumno-server', () => ({ temasAReforzar: async () => [] }))
vi.mock('@/lib/pagos-server', () => ({ leerPago: m.leerPago }))
vi.mock('@/components/docente/cargar-impreso', () => ({ CargarImpreso: () => null }))
vi.mock('@/components/docente/revisar-tarea', () => ({ RevisarTarea: () => null }))
vi.mock('@/lib/valoraciones-server', () => ({ cuestionarioPropio: m.cuestionarioPropio, borrarValoracion: m.borrarValoracion }))

import CargarPagina from '@/app/(app)/teacher/diagnosticos/cargar/[quizId]/page'
import ImprimirPagina from '@/app/(focus)/teacher/diagnosticos/imprimir/[quizId]/page'
import GraciasPage from '@/app/(publica)/precios/gracias/page'
import RevisarPagina from '@/app/(app)/teacher/tareas/[id]/revisar/page'
import { GET as quizzesGET } from '@/app/api/teacher/quizzes/route'
import { GET as historyGET } from '@/app/api/quiz/history/route'
import { DELETE as valoracionDELETE } from '@/app/api/teacher/quizzes/[id]/valoraciones/route'
import { destinoDeVuelta } from '@/lib/tarea-docente'
import { leerPedido } from '@/lib/pagos'

const params = <T extends object>(p: T) => Promise.resolve(p)
const BASURA_NUMERICA = ['abc', 'NaN', '-3', '0', '1.5', '1e3', '99999999999', '2147483648', '']

beforeEach(() => {
  m.docente = { id: 'd1', email: 'd@ejemplo.test' }
  m.viewer = { id: 'u1', isGuest: false }
  for (const f of [m.sql, m.leerPago, m.cuestionarioPropio, m.borrarValoracion]) f.mockReset()
  m.sql.mockResolvedValue([])
  m.leerPago.mockResolvedValue(null)
})

describe('LS360 · cargar e imprimir un diagnóstico (el NaN que viajaba al cliente)', () => {
  it.each(BASURA_NUMERICA)('/cargar?invitacion=%s sin alumno: 404, no `invitacion=NaN`', async (v) => {
    await expect(CargarPagina({ params: params({ quizId: '5' }), searchParams: params({ invitacion: v }) })).rejects.toBeInstanceOf(NoEncontrado)
  })

  it('/cargar sin ningún destino: 404', async () => {
    await expect(CargarPagina({ params: params({ quizId: '5' }), searchParams: params({}) })).rejects.toBeInstanceOf(NoEncontrado)
  })

  it('/cargar con una invitación válida o un alumno válido arma la consulta', async () => {
    const a = (await CargarPagina({ params: params({ quizId: '5' }), searchParams: params({ invitacion: '12' }) })) as { props: { consulta: string } }
    expect(a.props.consulta).toBe('invitacion=12')
    const b = (await CargarPagina({ params: params({ quizId: '5' }), searchParams: params({ alumno: 'google|1' }) })) as { props: { consulta: string } }
    expect(b.props.consulta).toBe('alumno=google%7C1')
  })

  it('/cargar con un alumno repetido (array) usa el primero; con basura de texto da 404', async () => {
    const a = (await CargarPagina({ params: params({ quizId: '5' }), searchParams: params({ alumno: ['x', 'y'] as unknown as string }) })) as { props: { consulta: string } }
    expect(a.props.consulta).toBe('alumno=x')
    await expect(CargarPagina({ params: params({ quizId: '5' }), searchParams: params({ alumno: 'a\u0000b' }) })).rejects.toBeInstanceOf(NoEncontrado)
    await expect(CargarPagina({ params: params({ quizId: '5' }), searchParams: params({ invitacion: ['1', '2'] as unknown as string }) })).resolves.toBeTruthy()
  })

  it.each(BASURA_NUMERICA)('/imprimir?grupo=%s o ?invitacion=%s sin alumno: 404', async (v) => {
    await expect(ImprimirPagina({ params: params({ quizId: '5' }), searchParams: params({ grupo: v }) })).rejects.toBeInstanceOf(NoEncontrado)
    await expect(ImprimirPagina({ params: params({ quizId: '5' }), searchParams: params({ invitacion: v }) })).rejects.toBeInstanceOf(NoEncontrado)
  })

  it('/imprimir con grupo o invitación válidos arma la consulta', async () => {
    const g = (await ImprimirPagina({ params: params({ quizId: '5' }), searchParams: params({ grupo: '3' }) })) as { props: { consulta: string } }
    expect(g.props.consulta).toBe('grupo=3')
    const i = (await ImprimirPagina({ params: params({ quizId: '5' }), searchParams: params({ invitacion: '4' }) })) as { props: { consulta: string } }
    expect(i.props.consulta).toBe('invitacion=4')
  })
})

describe('LS360 · /precios/gracias?pago=', () => {
  it.each(['abc', '-1', '0', '1.5', '1e3', '99999999999'])('?pago=%s no llega a la consulta', async (v) => {
    await GraciasPage({ searchParams: params({ pago: v }) })
    expect(m.leerPago).not.toHaveBeenCalled()
  })

  it('?pago=a&pago=b (array) tampoco si el primero es basura; con uno válido primero vale el primero; un pago válido se lee con la sesión', async () => {
    await GraciasPage({ searchParams: params({ pago: ['abc', '2'] as unknown as string }) })
    expect(m.leerPago).not.toHaveBeenCalled()
    await GraciasPage({ searchParams: params({ pago: ['7', 'x'] as unknown as string }) })
    expect(m.leerPago).toHaveBeenCalledWith('u1', 7)
    await GraciasPage({ searchParams: params({ pago: '42' }) })
    expect(m.leerPago).toHaveBeenCalledWith('u1', 42)
  })
})

describe('LS360 · ?volver= de la revisión de una tarea', () => {
  it('un `volver` repetido (array) o ajeno vuelve al panel, sin lanzar', () => {
    expect(destinoDeVuelta(['/teacher/a', '/teacher/b'] as unknown as string)).toBe('/teacher/a')
    expect(destinoDeVuelta([] as unknown as string)).toBe('/teacher')
    expect(destinoDeVuelta(42 as unknown as string)).toBe('/teacher')
    expect(destinoDeVuelta('https://otro.example')).toBe('/teacher')
    expect(destinoDeVuelta('/teacher/grupos/3')).toBe('/teacher/grupos/3')
  })

  it('la página con `?volver=a&volver=b` responde, no da 500', async () => {
    const r = (await RevisarPagina({ params: params({ id: '7' }), searchParams: params({ volver: ['/teacher/grupos/3', 'x'] as unknown as string }) })) as { props: { volver: string } }
    expect(r.props.volver).toBe('/teacher/grupos/3')
  })
})

describe('LS360 · el pedido de pago por la URL', () => {
  it('la materia del pase fuera de int4 no es un pedido válido', () => {
    expect(leerPedido({ plan: 'pase_alumno', forma: 'pase', materia: '99999999999' })).toBeNull()
    expect(leerPedido({ plan: 'pase_alumno', forma: 'pase', materia: '12' })).toMatchObject({ materia: 12 })
  })
})

describe('LS360 · APIs con parámetros de búsqueda', () => {
  it.each(['99999999999', '2147483648', '0', '-1', '1.5', 'abc'])('GET /api/teacher/quizzes?programId=%s: 400 sin consultar', async (v) => {
    const r = await quizzesGET(new Request(`http://x/api/teacher/quizzes?programId=${v}`))
    expect(r.status).toBe(400)
    expect(m.sql.mock.calls.filter(([p]) => /FROM teacher_quizzes/.test((p as TemplateStringsArray).join('?')))).toHaveLength(0)
  })

  it('GET /api/quiz/history?antesDe=<id fuera de int4> se ignora: no llega a la consulta como id', async () => {
    const valores: unknown[][] = []
    m.sql.mockImplementation(async (partes: unknown, ...v: unknown[]) => {
      const t = (partes as TemplateStringsArray).join('?')
      if (t.includes('SELECT id FROM users')) return [{ id: 'u1' }]
      if (t.includes('LIMIT 21')) valores.push(sinFragmentos(v))
      return []
    })
    const r = await historyGET(new Request(`http://x/api/quiz/history?antesDe=${encodeURIComponent('2026-11-20T15:00:00.123456Z|99999999999')}`))
    expect(r.status).toBe(200)
    expect(valores.at(-1)).toEqual(['u1', null, null, null])
  })

  it.each(['99999999999', '1e21', '-1', '1.5', 'abc', '100000'])('DELETE /api/teacher/quizzes/<id>/valoraciones?indice=%s: 400 sin tocar la base', async (v) => {
    const r = await valoracionDELETE(new Request(`http://x?indice=${v}`, { method: 'DELETE' }), { params: Promise.resolve({ id: '41' }) })
    expect(r.status).toBe(400)
    expect(m.cuestionarioPropio).not.toHaveBeenCalled()
    expect(m.borrarValoracion).not.toHaveBeenCalled()
  })
})

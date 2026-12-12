/**
 * LS354 · Una página con un segmento dinámico (`[id]`, `[userId]`) cuyo recurso no existe, es de otra persona o cuyo id es basura
 * (letras, negativo, fuera de int4, `%` mal escapado, NUL) da el 404 de siempre: nunca un 500 de la base ni un error de decodificación.
 * Lo ajeno se trata igual que lo inexistente (la lectura devuelve null y la página llama a `notFound()`).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  viewer: { id: 'u1', isGuest: false } as { id: string; isGuest: boolean } | null,
  docente: { id: 'd1', email: 'd@ejemplo.test' } as { id: string; email: string } | null,
  admin: { id: 'a1' } as { id: string } | null,
  reportePropio: vi.fn(async (): Promise<unknown> => null),
  sql: vi.fn(async (): Promise<unknown[]> => []),
  getOwnedClassroom: vi.fn(async (): Promise<unknown> => null),
  leerFichaInicial: vi.fn(async (): Promise<unknown> => null),
  fichaDeDocente: vi.fn(async (): Promise<unknown> => null),
}))

class NoEncontrado extends Error {}
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new NoEncontrado('NEXT_NOT_FOUND')
  },
  redirect: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({
  getViewer: async () => m.viewer,
  getTeacherViewer: async () => m.docente,
  getAdminViewer: async () => m.admin,
}))
vi.mock('@/lib/reportes-server', () => ({ reportePropio: m.reportePropio }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom: m.getOwnedClassroom }))
vi.mock('@/lib/admin/docentes-server', () => ({ fichaDeDocente: m.fichaDeDocente }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/navegacion-del-docente-server', () => ({ modalidadEInicioDelDocente: async () => ({ modalidad: 'particular', inicio: '/teacher' }) }))
vi.mock('@/components/docente/ficha-alumno', () => ({ FichaAlumno: () => null }))
vi.mock('@/lib/ficha-inicial-server', () => ({ leerFichaInicial: m.leerFichaInicial }))
vi.mock('@/lib/alumnos-docente-server', () => ({ nombreDelAlumno: async () => null }))

import { grupoDelDocente } from '@/lib/grupo-del-docente-server'
import ReportePropioPage from '@/app/(app)/reportes/[id]/page'
import TareaImpresa from '@/app/(focus)/teacher/tareas/[id]/imprimir/page'
import TareaImpresaUna from '@/app/(focus)/teacher/tareas/[id]/imprimir-una/page'
import FichaAlumnoPage from '@/app/(app)/teacher/alumnos/[userId]/page'
import DocenteAdminPage from '@/app/admin/docentes/[id]/page'

const con = <T,>(clave: string, valor: string) => ({ params: Promise.resolve({ [clave]: valor }) as Promise<T> })
const BASURA = ['abc', '-3', '0', '1.5', '1e3', '99999999999', '2147483648', '9'.repeat(40)]

beforeEach(() => {
  m.viewer = { id: 'u1', isGuest: false }
  m.docente = { id: 'd1', email: 'd@ejemplo.test' }
  m.admin = { id: 'a1' }
  for (const f of [m.reportePropio, m.sql, m.getOwnedClassroom, m.leerFichaInicial, m.fichaDeDocente]) f.mockReset()
  m.reportePropio.mockResolvedValue(null)
  m.sql.mockResolvedValue([])
  m.getOwnedClassroom.mockResolvedValue(null)
  m.leerFichaInicial.mockResolvedValue(null)
  m.fichaDeDocente.mockResolvedValue(null)
})

describe('LS354 · ids numéricos basura: 404 sin tocar la base', () => {
  it.each(BASURA)('grupoDelDocente(%s) da null sin consultar', async (id) => {
    expect(await grupoDelDocente(id)).toBeNull()
    expect(m.getOwnedClassroom).not.toHaveBeenCalled()
  })

  it('grupoDelDocente con un id válido sí consulta (y uno ajeno da null igual que uno inexistente)', async () => {
    expect(await grupoDelDocente('7')).toBeNull()
    expect(m.getOwnedClassroom).toHaveBeenCalledWith(7, 'd1')
  })

  it.each(BASURA)('/reportes/%s: 404 sin consultar', async (id) => {
    await expect(ReportePropioPage(con('id', id))).rejects.toBeInstanceOf(NoEncontrado)
    expect(m.reportePropio).not.toHaveBeenCalled()
  })

  it('/reportes/<id>: uno ajeno o borrado es 404; uno propio se lee con el id de la sesión', async () => {
    await expect(ReportePropioPage(con('id', '5'))).rejects.toBeInstanceOf(NoEncontrado)
    expect(m.reportePropio).toHaveBeenCalledWith('u1', 5)
  })

  it.each(BASURA)('tarea impresa /%s/imprimir y /imprimir-una: 404 sin consultar', async (id) => {
    await expect(TareaImpresa(con('id', id))).rejects.toBeInstanceOf(NoEncontrado)
    await expect(TareaImpresaUna(con('id', id))).rejects.toBeInstanceOf(NoEncontrado)
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('tarea impresa de otro docente o borrada: 404 (la consulta no devuelve fila)', async () => {
    await expect(TareaImpresa(con('id', '12'))).rejects.toBeInstanceOf(NoEncontrado)
    await expect(TareaImpresaUna(con('id', '12'))).rejects.toBeInstanceOf(NoEncontrado)
    expect(m.sql).toHaveBeenCalledTimes(2)
  })
})

describe('LS354 · ids de texto basura: 404 y no un error de decodificación', () => {
  const MALOS = ['%E0%A4%A', '%', 'ab%00cd', '%00', 'x'.repeat(300), '%0A']

  it.each(MALOS)('/teacher/alumnos/%s: 404 sin consultar', async (id) => {
    await expect(FichaAlumnoPage(con('userId', id))).rejects.toBeInstanceOf(NoEncontrado)
    expect(m.leerFichaInicial).not.toHaveBeenCalled()
  })

  it('/teacher/alumnos/<id> con un id escapado bien (un id de Google) se lee ya decodificado', async () => {
    m.leerFichaInicial.mockResolvedValue({ ficha: {} })
    await FichaAlumnoPage(con('userId', 'google%7C123'))
    expect(m.leerFichaInicial).toHaveBeenCalledWith({ id: 'd1', email: 'd@ejemplo.test' }, 'google|123')
  })

  it.each(MALOS)('/admin/docentes/%s: 404 sin consultar', async (id) => {
    await expect(DocenteAdminPage(con('id', id))).rejects.toBeInstanceOf(NoEncontrado)
    expect(m.fichaDeDocente).not.toHaveBeenCalled()
  })

  it('/admin/docentes/<id> inexistente: 404', async () => {
    await expect(DocenteAdminPage(con('id', 'nadie'))).rejects.toBeInstanceOf(NoEncontrado)
    expect(m.fichaDeDocente).toHaveBeenCalledWith('nadie')
  })
})

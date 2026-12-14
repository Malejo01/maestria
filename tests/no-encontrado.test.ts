import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS458 · Lo que pasa cuando algo no existe o no es tuyo: la 404 de siempre (`notFound()`), igual para un id que no existe, uno de
 * otra docente y uno mal formado, sin confirmar que existe. Las pantallas que lo resuelven en el navegador tienen su test al lado
 * (`ficha-alumno.ls458`, `autodidacta/[id]/page`).
 */
const m = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  getTeacherViewer: vi.fn(),
  getOwnedClassroom: vi.fn(),
  leerFichaInicial: vi.fn(),
}))
vi.mock('next/navigation', () => ({ notFound: m.notFound, redirect: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer, getViewer: vi.fn() }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom: m.getOwnedClassroom }))
vi.mock('@/lib/ficha-inicial-server', () => ({ leerFichaInicial: m.leerFichaInicial }))
vi.mock('@/lib/navegacion-del-docente-server', () => ({ modalidadEInicioDelDocente: vi.fn(async () => ({ modalidad: null, inicio: null })) }))
vi.mock('@/lib/etiqueta-materia-server', () => ({ etiquetaDeMateriaDe: vi.fn(async () => 'Materia') }))
vi.mock('@/lib/alumnos-docente-server', () => ({ nombreDelAlumno: vi.fn() }))
vi.mock('@/lib/titulo-de-tarea-server', () => ({ tituloDeTareaDelDocente: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/components/docente/grupo/pagina-del-grupo', () => ({ PaginaDelGrupo: () => null }))
vi.mock('@/components/docente/ficha-alumno', () => ({ FichaAlumno: () => null }))
vi.mock('@/components/docente/ficha-invitacion', () => ({ FichaInvitacion: () => null }))
vi.mock('@/components/docente/revisar-tarea', () => ({ RevisarTarea: () => null }))
vi.mock('@/components/muestra/cuestionario-de-muestra', () => ({ CuestionarioDeMuestra: () => null }))

import GrupoPage from '@/app/(app)/teacher/grupos/[id]/page'
import FichaAlumnoPage from '@/app/(app)/teacher/alumnos/[userId]/page'
import FichaInvitacionPage from '@/app/(app)/teacher/alumnos/invitacion/[id]/page'
import RevisarTareaPage from '@/app/(app)/teacher/tareas/[id]/revisar/page'
import MuestraPage from '@/app/(entrada)/probar/[nivel]/page'

const MALOS = ['abc', '1.5', '-3', '0', '1e3', '99999999999', '12abc']

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'doc-1', email: 'doc@staging.invalid', role: 'DOCENTE' })
})

describe('LS458 · /teacher/grupos/[id]', () => {
  const abrir = (id: string) => GrupoPage({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) })

  it('un grupo que no existe y uno de otra docente dan lo mismo: notFound()', async () => {
    m.getOwnedClassroom.mockResolvedValue(null)
    await expect(abrir('404')).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(abrir('7')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.getOwnedClassroom).toHaveBeenCalledWith(7, 'doc-1')
  })

  it('un id mal formado: notFound() sin siquiera consultar la base', async () => {
    for (const malo of MALOS) await expect(abrir(malo)).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.getOwnedClassroom).not.toHaveBeenCalled()
  })

  it('sin docente con sesión: notFound()', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    await expect(abrir('7')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('su propio grupo se dibuja', async () => {
    m.getOwnedClassroom.mockResolvedValue({ id: 7, name: 'Grupo', teacher_id: 'doc-1', teacher_program_id: 3, subject_name: 'Lengua' })
    await expect(abrir('7')).resolves.toBeTruthy()
    expect(m.notFound).not.toHaveBeenCalled()
  })
})

describe('LS458 · /teacher/alumnos/[userId]', () => {
  const abrir = (userId: string) => FichaAlumnoPage({ params: Promise.resolve({ userId }) })

  it('un alumno que no existe o es de otra docente (la lectura da null): notFound()', async () => {
    m.leerFichaInicial.mockResolvedValue(null)
    await expect(abrir('alu-9')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('un id con caracteres de control o larguísimo: notFound() sin consultar', async () => {
    await expect(abrir('a%00b')).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(abrir('x'.repeat(500))).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.leerFichaInicial).not.toHaveBeenCalled()
  })

  it('un fallo de lectura NO es «no existe»: la pantalla se dibuja y lo pide de nuevo', async () => {
    m.leerFichaInicial.mockRejectedValue(new Error('base caída'))
    await expect(abrir('alu-1')).resolves.toBeTruthy()
    expect(m.notFound).not.toHaveBeenCalled()
  })

  it('su alumno se dibuja', async () => {
    m.leerFichaInicial.mockResolvedValue({ ficha: {} })
    await expect(abrir('alu-1')).resolves.toBeTruthy()
  })
})

describe('LS458 · ids mal formados en /teacher/alumnos/invitacion/[id] y /teacher/tareas/[id]/revisar', () => {
  it('la invitación: notFound() con cualquier id que no sea un entero positivo de la base', async () => {
    for (const malo of MALOS) await expect(FichaInvitacionPage({ params: Promise.resolve({ id: malo }) })).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(FichaInvitacionPage({ params: Promise.resolve({ id: '5' }) })).resolves.toBeTruthy()
  })

  it('revisar la tarea: lo mismo', async () => {
    const abrir = (id: string) => RevisarTareaPage({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) })
    for (const malo of MALOS) await expect(abrir(malo)).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(abrir('5')).resolves.toBeTruthy()
  })
})

describe('LS458 · /probar/[nivel]', () => {
  it('un nivel que no existe: notFound()', async () => {
    await expect(MuestraPage({ params: Promise.resolve({ nivel: 'universo' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(MuestraPage({ params: Promise.resolve({ nivel: '<script>' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })
})

describe('LS458 · hay una 404 para la raíz y para cada sección con marco propio (la barra se conserva)', () => {
  for (const ruta of ['app/not-found.tsx', 'app/(app)/not-found.tsx', 'app/admin/not-found.tsx']) {
    it(`${ruta}: exporta la pantalla y el título de pestaña`, () => {
      const cuerpo = readFileSync(join(__dirname, '..', ruta), 'utf8')
      expect(existsSync(join(__dirname, '..', ruta))).toBe(true)
      expect(cuerpo).toContain('export default NoEncontradaPorRol')
      expect(cuerpo).toContain('NO_ENCONTRADA.tituloPestana')
    })
  }
})

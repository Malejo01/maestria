// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'

/** L46 · C583 y C584. */
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') }, useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'coord' }) }))
vi.mock('@/lib/instituciones', async (original) => ({ ...(await original<typeof import('@/lib/instituciones')>()), institucionesActivas: () => true }))
vi.mock('@/lib/instituciones-server', () => ({
  miInstitucion: async () => ({ id: 1, nombre: 'Instituto Demo', rol: 'coordinacion' }),
  vistaDeCoordinacion: async () => ({ institucion: { id: 1, nombre: 'Instituto Demo' }, cursos: [], totales: { alumnos: 0, entregas: 0 }, temasFlojos: [] }),
  docentesDeLaInstitucion: async () => [],
  invitacionesPendientes: async () => [],
}))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true, cursosDeLaDocente: async () => [], cursosCerradosDeLaDocente: async () => [], programasParaCurso: async () => [], sugerenciasDeMisCursos: async () => new Map() }))
vi.mock('@/lib/institucion-anterior-server', () => ({ institucionDeLaQueSalio: async () => null }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/components/institucion/cursos-docente', () => ({ CursosDocente: () => null }))
vi.mock('@/components/institucion/gestion-de-la-institucion', () => ({ GestionDeLaInstitucion: () => null }))
vi.mock('@/components/institucion/invitar-y-refrescar', () => ({ InvitarYRefrescar: () => null }))

import Coordinacion from './page'
import Cursos from './cursos/page'

afterEach(cleanup)

describe.each([
  ['Coordinación', Coordinacion],
  ['Cursos del instituto', Cursos],
])('C584 · %s', (_nombre, Pagina) => {
  it('el enlace para volver dice «Hoy» y lleva a Hoy', async () => {
    render((await Pagina()) as never)
    expect(screen.getByRole('link', { name: 'Hoy' }).getAttribute('href')).toBe('/teacher')
    expect(screen.queryByRole('link', { name: 'Mi cuenta' })).toBeNull()
  })
})

describe('C583 · «alumnos» en el flujo del instituto', () => {
  it('lib/textos.ts solo dice «alumnas» en el banco de programas del admin', () => {
    const conAlumnas = readFileSync('lib/textos.ts', 'utf8')
      .split('\n')
      .filter((l) => /alumnas/i.test(l) && !/^\s*(\*|\/\/|\/\*)/.test(l))
    expect(conAlumnas.filter((l) => !/se muestran a las alumnas sin usar IA|[Dd]ejan? de servirse a las alumnas|se sirve otra vez a las alumnas/.test(l))).toEqual([])
  })
})

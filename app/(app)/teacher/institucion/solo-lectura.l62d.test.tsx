// @vitest-environment jsdom
/** ux70 · El párrafo de «solo de lectura» habla de grupos: sin grupos no va. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { INSTITUCION } from '@/lib/textos'

const h = vi.hoisted(() => ({ cursos: [] as unknown[] }))
vi.mock('next/navigation', () => ({ notFound: vi.fn(), useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'coord' }) }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => false, cursosDeLaDocente: async () => [] }))
vi.mock('@/lib/instituciones-server', () => ({
  invitacionesPendientes: async () => [],
  docentesDeLaInstitucion: async () => [],
  vistaDeCoordinacion: async () => ({ institucion: { id: 7, nombre: 'Instituto' }, cursos: h.cursos, temasFlojos: [], totales: { alumnos: null, entregas: null } }),
}))
vi.mock('@/lib/portal-de-la-coordinacion-server', () => ({ portalDeLaCoordinacion: async () => null, materiasDelPortal: async () => null }))
vi.mock('@/lib/rotulo-de-invitacion-server', () => ({ rotulosDeInvitaciones: async () => null }))
vi.mock('@/components/institucion/cursos-de-la-coordinacion', () => ({ CursosDeLaCoordinacion: () => null }))
vi.mock('@/components/institucion/gestion-de-la-institucion', () => ({ GestionDeLaInstitucion: () => null }))
vi.mock('@/components/institucion/invitar-y-refrescar', () => ({ InvitarYRefrescar: () => null }))

import Page from './page'

const SOLO = INSTITUCION.coordinacion.soloLectura
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

async function pantalla(cursos: unknown[]) {
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  h.cursos = cursos
  return render(await Page()).container.textContent
}

describe('ux70 · el párrafo de solo lectura', () => {
  it('sin grupos no se muestra', async () => {
    expect(await pantalla([])).not.toContain(SOLO)
  })
  it('con un grupo, sí', async () => {
    expect(await pantalla([{ id: 1 }])).toContain(SOLO)
  })
})

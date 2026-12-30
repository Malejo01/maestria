// @vitest-environment jsdom
/** L59 · K5: el encabezado de la coordinación habla de los cursos con link solo con la llave de totales. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { INSTITUCION } from '@/lib/textos'

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'coord' }) }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => false, cursosDeLaDocente: async () => [] }))
vi.mock('@/lib/instituciones-server', () => ({
  miInstitucion: async () => ({ id: 7, nombre: 'Instituto', rol: 'coordinacion' }),
  vistaDeCoordinacion: async () => ({ institucion: { id: 7, nombre: 'Instituto' }, cursos: [], temasFlojos: [], totales: { alumnos: null, entregas: null } }),
  invitacionesPendientes: async () => [],
  docentesDeLaInstitucion: async () => [],
}))
vi.mock('@/lib/instituciones-totales-link-server', () => ({ totalesDeLink: async () => null }))
vi.mock('@/lib/portal-de-la-coordinacion-server', () => ({ portalDeLaCoordinacion: async () => null }))
vi.mock('@/components/institucion/gestion-de-la-institucion', () => ({ GestionDeLaInstitucion: () => null }))
vi.mock('@/components/institucion/invitar-y-refrescar', () => ({ InvitarYRefrescar: () => null }))

import Page from './page'

const c = INSTITUCION.coordinacion
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('K5', () => {
  it.each([['1', () => c.detalleConTotales], ['', () => c.detalle]])('llave=%s', async (llave, esperado) => {
    vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
    vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', llave)
    const d = render(await Page()).container
    expect(d.querySelector('header')!.textContent).toContain(esperado())
  })
})

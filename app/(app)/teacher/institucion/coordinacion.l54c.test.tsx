// @vitest-environment jsdom
/** L54 · C664 y C665: cuántos cursos con link hay abiertos, qué no cuentan los temas y qué es de solo lectura. Datos ficticios. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'coord' }) }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true, cursosDeLaDocente: async () => [] }))
vi.mock('@/lib/instituciones-server', () => ({
  miInstitucion: async () => ({ id: 7, nombre: 'Instituto', rol: 'coordinacion' }),
  vistaDeCoordinacion: async () => ({ institucion: { id: 7, nombre: 'Instituto' }, cursos: [{ id: 1, curso: 'C1', materia: 'M', docente: 'Docente', alumnos: null, tareas: 0, entregas: null, temasFlojos: null, enRango: {} }], temasFlojos: [], totales: { alumnos: null, entregas: null } }),
  invitacionesPendientes: async () => [],
  docentesDeLaInstitucion: async () => [{ userId: 'otra', nombre: 'Docente', rol: 'docente' }],
}))
vi.mock('@/components/institucion/gestion-de-la-institucion', () => ({ GestionDeLaInstitucion: () => null }))
vi.mock('@/components/institucion/invitar-y-refrescar', () => ({ InvitarYRefrescar: () => null }))

import Page from './page'

afterEach(() => {
  cleanup()
  sqlMock.mockReset()
  vi.unstubAllEnvs()
})

async function pantalla(abiertos: number) {
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '1')
  sqlMock.mockResolvedValue([{ alumnos: null, practicas: null, promedio: null, abiertos }])
  return render(await Page()).container
}

describe('C664 · los cursos con link', () => {
  it('dice cuántos hay abiertos aunque ninguno llegue a 5 alumnos', async () => {
    const d = await pantalla(2)
    expect(d.querySelector('[data-totales-de-link]')?.textContent).toContain('Cursos con link abiertos: 2')
    const consulta = (sqlMock.mock.calls[0][0] as string[]).join('?')
    expect(consulta).toMatch(/AS abiertos/)
    expect(consulta).toContain('cerrado_el IS NULL')
  })

  it('los temas dicen que no los incluyen', async () => {
    const d = await pantalla(0)
    expect(d.textContent).toContain('Se calcula con los grupos de tareas de 5 alumnos o más. Por eso puede no coincidir con la tabla de arriba. No incluye los cursos con link.')
  })
})

describe('C665 · qué es de solo lectura', () => {
  it('los grupos y los totales, no toda la pantalla', async () => {
    const d = await pantalla(0)
    expect(d.textContent).toContain('Los grupos y los totales son solo de lectura.')
    expect(d.textContent).not.toContain('Esta pantalla es solo de lectura')
  })
})

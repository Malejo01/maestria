// @vitest-environment jsdom
/** L56 · C675, C676 y C679: la coordinación sin grupos y con cursos con link. Datos ficticios. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { INSTITUCION } from '@/lib/textos'

const m = vi.hoisted(() => ({ sql: vi.fn(), vista: vi.fn(), gestion: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'coord' }) }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true, cursosDeLaDocente: async () => [] }))
vi.mock('@/lib/instituciones-server', () => ({
  miInstitucion: async () => ({ id: 7, nombre: 'Instituto', rol: 'coordinacion' }),
  vistaDeCoordinacion: m.vista,
  invitacionesPendientes: async () => [],
  docentesDeLaInstitucion: async () => [{ userId: 'otra', nombre: 'Docente', rol: 'docente' }],
}))
vi.mock('@/components/institucion/gestion-de-la-institucion', () => ({
  GestionDeLaInstitucion: (p: unknown) => {
    m.gestion(p)
    return null
  },
}))
vi.mock('@/components/institucion/invitar-y-refrescar', () => ({ InvitarYRefrescar: () => null }))

import Page from './page'

const c = INSTITUCION.coordinacion
const GRUPO = { id: 1, curso: 'C1', materia: 'M', docente: 'Docente', alumnos: null, tareas: 0, entregas: null, temasFlojos: null, enRango: {} }

afterEach(() => {
  cleanup()
  m.sql.mockReset()
  m.gestion.mockReset()
  vi.unstubAllEnvs()
})

async function pantalla({ abiertos = 0, grupos = [] as unknown[], totales = true } = {}) {
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', totales ? '1' : '')
  m.sql.mockResolvedValue([{ alumnos: null, practicas: null, promedio: null, abiertos }])
  m.vista.mockResolvedValue({ institucion: { id: 7, nombre: 'Instituto' }, cursos: grupos, temasFlojos: [], totales: { alumnos: 0, entregas: 0 } })
  return render(await Page()).container
}

const antes = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

describe('C675 · sin grupos y con cursos con link abiertos', () => {
  it('los totales van primero y el vacío de grupos es una línea', async () => {
    const d = await pantalla({ abiertos: 1 })
    const totales = d.querySelector('[data-totales-de-link]')!
    const grupos = d.querySelector('[aria-labelledby="coordinacion-cursos"]')!
    expect(antes(totales, grupos)).toBe(true)
    // L63 (ux75-4): debajo va siempre qué se cuenta.
    expect(grupos.textContent).toBe(c.cursosTitulo + c.cursosVacioEnUnaLinea + c.cursosVacioConTotales)
    expect(d.textContent).toContain(c.detalleConTotales)
  })

  it('sin cursos con link abiertos, queda como estaba', async () => {
    const d = await pantalla({ abiertos: 0 })
    const grupos = d.querySelector('[aria-labelledby="coordinacion-cursos"]')!
    expect(antes(grupos, d.querySelector('[data-totales-de-link]')!)).toBe(true)
    expect(grupos.textContent).toContain(c.cursosVacioConTotales)
  })
})

describe('C676 · los temas solo salen de los grupos', () => {
  it('sin grupos no está la sección ni la aclaración de la tabla', async () => {
    const d = await pantalla({ abiertos: 1 })
    expect(d.querySelector('#coordinacion-temas')).toBeNull()
    expect(d.textContent).not.toContain('la tabla de arriba')
  })

  it('con la llave apagada y sin grupos, la sección queda como estaba', async () => {
    const d = await pantalla({ totales: false })
    expect(d.querySelector('#coordinacion-temas')).not.toBeNull()
    expect(d.textContent).toContain(c.temasDetalle)
  })

  it('con grupos, igual que antes', async () => {
    const d = await pantalla({ grupos: [GRUPO] })
    expect(d.textContent).toContain(c.temasDetalle)
  })
})

describe('C679 · la página le pasa la llave a la gestión', () => {
  it.each([true, false])('totales=%s', async (totales) => {
    await pantalla({ totales })
    expect(m.gestion.mock.lastCall![0]).toMatchObject({ conTotales: totales })
  })
})

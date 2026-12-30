// @vitest-environment jsdom
/** L40-d (H5) · La pantalla de la coordinación: apagada la variable, como hoy; prendida, totales sin nombres ni mails de alumnos. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.hoisted(() => vi.fn())
// L62-6 · El rótulo de las invitaciones tiene sus tests (l62c): acá, como sin la 094.
vi.mock('@/lib/rotulo-de-invitacion-server', () => ({ rotulosDeInvitaciones: async () => null }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
// L63 (ux75-1) · El conteo de cursos por docente tiene sus tests (coordinacion.l63d): acá, sin dato, así `sql` es solo de los totales.
vi.mock('@/lib/instituciones-admin-server', () => ({ cursosDeLasDocentes: async () => null }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'coord' }) }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true, cursosDeLaDocente: async () => [] }))
vi.mock('@/lib/instituciones-server', () => ({
  miInstitucion: async () => ({ id: 7, nombre: 'Instituto', rol: 'coordinacion' }),
  vistaDeCoordinacion: async () => ({ institucion: { id: 7, nombre: 'Instituto' }, cursos: [], temasFlojos: [], totales: { alumnos: null, entregas: null } }),
  invitacionesPendientes: async () => [],
  docentesDeLaInstitucion: async () => [],
}))
vi.mock('@/components/institucion/gestion-de-la-institucion', () => ({ GestionDeLaInstitucion: () => null }))
vi.mock('@/components/institucion/invitar-y-refrescar', () => ({ InvitarYRefrescar: () => null }))

import Page from './page'
import { INSTITUCION } from '@/lib/textos'

const c = INSTITUCION.coordinacion
const SEMBRADA = { cursos: 3, cursos_con_practica: 3, cursos_con_nota: 3, alumnos: 12, practicas: 30, promedio: '7.4', name: 'Ana Sembrada', email: 'ana.sembrada@ejemplo.test' }

afterEach(() => {
  cleanup()
  sqlMock.mockReset()
  vi.unstubAllEnvs()
})

async function pantalla(variable: string) {
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', variable)
  sqlMock.mockResolvedValue([SEMBRADA])
  return render(await Page()).container
}

describe('L40-d · /teacher/institucion', () => {
  it('variable apagada: el texto de hoy, sin totales y sin consultar', async () => {
    const d = await pantalla('')
    expect(d.textContent).toContain(c.cursosVacio.detalle)
    expect(d.querySelector('[data-totales-de-link]')).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('variable prendida: totales y texto nuevo, sin nombres ni mails', async () => {
    const d = await pantalla('1')
    const totales = d.querySelector('[data-totales-de-link]')?.textContent ?? ''
    for (const parte of [c.totalesDeLink.titulo, c.totalesDeLink.detalle, '12', '30', '7,4']) expect(totales).toContain(parte)
    expect(d.textContent).toContain(c.cursosVacioConTotales)
    expect(d.textContent).not.toContain(c.cursosVacio.detalle)
    expect(d.innerHTML).not.toMatch(/Sembrada|ejemplo\.test/)
  })

  it('si la lectura de los totales falla, la pantalla se ve como hoy', async () => {
    vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
    vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '1')
    sqlMock.mockRejectedValue(new Error('sin base'))
    const d = render(await Page()).container
    expect(d.querySelector('[data-totales-de-link]')).toBeNull()
    expect(d.textContent).toContain(c.cursosVacio.detalle)
  })
})

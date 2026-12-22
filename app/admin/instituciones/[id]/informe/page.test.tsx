import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  admin: vi.fn(),
  obtener: vi.fn(),
  leer: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('next/navigation', () => ({ notFound: m.notFound }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: m.admin }))
vi.mock('@/lib/portal-institucion-server', () => ({ obtenerInstitucion: m.obtener }))
vi.mock('@/lib/informe-del-instituto-server', async (original) => ({ ...(await original<typeof import('@/lib/informe-del-instituto-server')>()), leerInformeDelInstituto: m.leer, hoyDelInforme: () => '2026-12-22' }))
vi.mock('@/lib/db', () => ({ sql: Object.assign(vi.fn(), { query: vi.fn() }) }))

import { renderToStaticMarkup } from 'react-dom/server'
import Pagina from './page'

const params = Promise.resolve({ id: '7' })
const sinQuery = Promise.resolve({})
const turno = { tipo: 'mesa', nombre: 'Mesa de febrero', desde: '2027-02-08', hasta: '2027-03-12' }
const materia = { programaId: 3, nombre: 'Álgebra I', entraron: 20, practicaron: 12, dosOMas: 8, practicasPorAlumno: 3, temasFlojos: [], opinion: { segundaPractica: { respuestas: 0, promedio: null }, postExamen: { respuestas: 0, promedio: null } }, tp: 0, aprobados: 'sin dato (falta la 082)' }

beforeEach(() => {
  vi.clearAllMocks()
  m.admin.mockResolvedValue({ id: 'admin' })
  m.obtener.mockResolvedValue({ id: 7, nombre: 'Instituto Demo', slug: 'demo', calendario: [], conCalendario: false })
  // Datos de personas que NO deben llegar al HTML aunque la lectura los trajera de más.
  m.leer.mockResolvedValue({ institucionId: 7, hay082: false, ventana: { desde: '2026-09-23', hasta: '2026-12-22', turno: null, origen: 'ultimos_dias' }, programas: [{ ...materia, alumno: 'Zulema Pérez', email: 'zulema@alumnos.example', userId: 'stg-secreto-1' }] })
})

describe('COM7 · /admin/instituciones/[id]/informe', () => {
  it('da 404 a quien no es admin, sin leer nada', async () => {
    m.admin.mockResolvedValue(null)
    await expect(Pagina({ params, searchParams: sinQuery })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.obtener).not.toHaveBeenCalled()
    expect(m.leer).not.toHaveBeenCalled()
  })

  it('da 404 con un id que no es un número o un instituto que no existe', async () => {
    await expect(Pagina({ params: Promise.resolve({ id: 'abc' }), searchParams: sinQuery })).rejects.toThrow('NEXT_NOT_FOUND')
    m.obtener.mockResolvedValue(null)
    await expect(Pagina({ params, searchParams: sinQuery })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('el admin ve el informe con la nota fija, la materia y los aprobados sin dato; ningún nombre ni mail', async () => {
    const html = renderToStaticMarkup(await Pagina({ params, searchParams: sinQuery }))
    expect(html).toContain('data-informe-del-piloto')
    expect(html).toContain('Datos agregados, sin nombres.')
    expect(html).toContain('Álgebra I')
    expect(html).toContain('sin dato (falta la 082)')
    for (const nombre of ['Zulema', 'zulema@', 'alumnos.example', 'stg-secreto-1']) expect(html).not.toContain(nombre)
  })

  it('sin calendario la ventana es de 90 días y se avisa', async () => {
    const html = renderToStaticMarkup(await Pagina({ params, searchParams: sinQuery }))
    expect(m.leer.mock.calls[0][1]).toMatchObject({ desde: '2026-09-23', hasta: '2026-12-22', origen: 'ultimos_dias' })
    expect(html).toContain('Los últimos 90 días')
  })

  it('con calendario ofrece los turnos y ?turno= elige uno', async () => {
    m.obtener.mockResolvedValue({ id: 7, nombre: 'Instituto Demo', slug: 'demo', calendario: [turno], conCalendario: true })
    const html = renderToStaticMarkup(await Pagina({ params, searchParams: Promise.resolve({ turno: '0' }) }))
    expect(m.leer.mock.calls[0][1]).toMatchObject({ desde: '2027-02-08', hasta: '2027-03-12', turno: 'Mesa de febrero', origen: 'turno' })
    expect(html).toContain('href="/admin/instituciones/7/informe?turno=0"')
    expect(html).toContain('Mesa de febrero')
  })

  it('sin la 071 muestra el aviso y no el informe', async () => {
    m.leer.mockResolvedValue('sin_migracion')
    const html = renderToStaticMarkup(await Pagina({ params, searchParams: sinQuery }))
    expect(html).toContain('Falta correr la migración 071')
    expect(html).not.toContain('data-informe-del-piloto')
  })

  it('la página no escribe: sin INSERT, UPDATE ni DELETE en su fuente', () => {
    for (const ruta of ['page.tsx', '../../../../../components/admin/instituciones/informe-del-piloto.tsx']) {
      expect(readFileSync(join(__dirname, ruta), 'utf8')).not.toMatch(/\b(insert|update|delete)\b/i)
    }
  })
})

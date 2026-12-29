import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L39-a · /admin/planes: «Para devolver» arriba (C523) y el buscador (C531). */
const m = vi.hoisted(() => ({ sql: vi.fn(), docentes: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: vi.fn(async () => ({ id: 'admin' })) }))
vi.mock('@/lib/garantia-server', () => ({ candidatosALaGarantia: vi.fn(async () => []) }))
vi.mock('@/lib/planes-server', () => ({ listarDocentesConPlan: m.docentes }))
vi.mock('@/components/admin/acreditar-plan', () => ({ AcreditarPlan: () => null }))
vi.mock('@/components/admin/marcar-fundadora', () => ({ MarcarFundadora: () => null }))

import PlanesAdminPage from './page'
import { PLANES_ADMIN, SALUD } from '@/lib/textos'

const docente = (id: string, nombre: string, email: string) => ({
  id, nombre, email, alumnos: 0, notas: null,
  resumen: { estado: 'gratis', cupo: null, nivel: null, venceEl: null, avisoDePruebaPendiente: false, fundadoraDesde: null, tipo: 'particular', aulaCursos: 0 },
})
const dibujar = async () => renderToStaticMarkup(await PlanesAdminPage())

beforeEach(() => {
  vi.clearAllMocks()
  m.sql.mockResolvedValue([])
  m.docentes.mockResolvedValue([docente('a', 'María Gómez', 'maria@ejemplo.test'), docente('b', 'Juan Pérez', 'jp@ejemplo.test')])
})

describe('C523 · «Para devolver» arriba de todo', () => {
  it('aparece aunque haya más de 10 pagos más nuevos, antes que las demás secciones', async () => {
    const nuevos = Array.from({ length: 10 }, (_, i) => ({ id: 100 + i, monto: 1000, estado: 'aprobado', detalle: {}, codigo: null, creado_el: '2026-12-28T10:00:00Z', acreditado_el: null, docente: 'X' }))
    m.sql.mockImplementation(async (partes: TemplateStringsArray) =>
      partes.join('?').includes("'sin_persona' = 'true'") ? [{ id: 7, monto: 10000, mp_payment_id: '9001', creado_el: '2026-11-01T10:00:00Z' }] : nuevos,
    )
    const html = await dibujar()
    expect(html).toContain('data-pagos-para-devolver="1"')
    expect(html).toContain(SALUD.pagos.fila(7, 'Cuenta borrada'))
    expect(html.indexOf('id="para-devolver"')).toBeLessThan(html.indexOf('id="garantia"'))
  })

  it('sin ninguno no hay sección; si la lectura falla, lo dice', async () => {
    expect(await dibujar()).not.toContain('id="para-devolver"')
    m.sql.mockRejectedValue(new Error('base caída'))
    expect(await dibujar()).toContain(SALUD.pagos.paraDevolverFallo)
  })
})

describe('C532 · el buscador filtra en el navegador', () => {
  it('la lista llega entera y el nombre no viaja en la URL', async () => {
    const html = await dibujar()
    expect(html).toContain(PLANES_ADMIN.buscar)
    expect(html).toContain('María Gómez')
    expect(html).toContain('Juan Pérez')
    expect(html).not.toContain('name="q"')
    expect(html).not.toContain('method="get"')
  })

  it('sin nombre usa el texto de Planes', async () => {
    m.docentes.mockResolvedValue([docente('c', '', 'c@ejemplo.test')])
    expect(PLANES_ADMIN.sinNombre).toBe('Sin nombre')
    expect(await dibujar()).toContain(PLANES_ADMIN.sinNombre)
  })
})

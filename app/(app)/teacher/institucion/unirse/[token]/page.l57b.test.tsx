import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L57: el link de coordinación de un instituto que ya tiene una se avisa al abrirlo. */
const m = vi.hoisted(() => ({ asignada: vi.fn(), invitacion: vi.fn(), puede: vi.fn(), mia: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'u1', isGuest: false }) }))
vi.mock('@/lib/instituciones', () => ({ institucionesActivas: () => true }))
vi.mock('@/lib/instituciones-server', () => ({ institucionDeLaInvitacion: m.invitacion, puedeSumarseComoDocente: m.puede, rolDeLaCuenta: async () => 'ALUMNO', miInstitucion: m.mia }))
vi.mock('@/lib/invitacion-de-coordinacion-server', () => ({ coordinacionYaAsignada: m.asignada }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound: vi.fn() }))
vi.mock('@/components/institucion/aceptar-invitacion', () => ({ AceptarInvitacion: ({ coordinacion }: { coordinacion?: boolean }) => `con-boton coordinacion=${Boolean(coordinacion)}` }))
vi.mock('@/components/institucion/ya-sos-docente', () => ({ YaSosDocente: ({ institucion, coordinacion }: { institucion: string; coordinacion?: boolean }) => `ya ${institucion} coordinacion=${Boolean(coordinacion)}` }))
vi.mock('@/components/institucion/coordinacion-ocupada', () => ({ CoordinacionOcupada: () => 'ocupada' }))

import { renderToStaticMarkup } from 'react-dom/server'
import Pagina from './page'

const abrir = async () => renderToStaticMarkup(await Pagina({ params: Promise.resolve({ token: 'T'.repeat(43) }) }))

beforeEach(() => {
  vi.clearAllMocks()
  m.puede.mockResolvedValue(true)
  m.invitacion.mockResolvedValue({ nombre: 'Instituto eqa' })
  m.asignada.mockResolvedValue(true)
  m.mia.mockResolvedValue(null)
})

describe('abrir el link', () => {
  it.each([
    ['vigente', () => {}],
    ['ya vencido al aceptarse otro', () => m.invitacion.mockResolvedValue(null)],
    ['con cuenta de alumno', () => m.puede.mockResolvedValue(false)],
  ])('%s: el aviso y nada más', async (_caso, preparar) => {
    preparar()
    const html = await abrir()
    expect(html).toContain('ocupada')
    expect(html).not.toContain('con-boton')
  })
  it('sin coordinación asignada, como siempre', async () => {
    m.asignada.mockResolvedValue(false)
    expect(await abrir()).toContain('con-boton coordinacion=false')
  })
  it('el de coordinación lo dice la misma lectura de la invitación', async () => {
    m.asignada.mockResolvedValue(false)
    m.invitacion.mockResolvedValue({ nombre: 'Instituto eqa', coordinacion: true })
    expect(await abrir()).toContain('con-boton coordinacion=true')
  })
  it('si esa lectura falla, no se ofrece nada', async () => {
    m.invitacion.mockRejectedValue(new Error('timeout'))
    expect(await abrir()).not.toContain('con-boton')
  })
  it.each([['docente', false], ['coordinacion', true]])('quien vuelve a su link usado siendo %s lee que ya está', async (rol, coordinacion) => {
    m.asignada.mockResolvedValue(false)
    m.invitacion.mockResolvedValue(null)
    m.mia.mockResolvedValue({ id: 3, nombre: 'Instituto eqa', rol })
    expect(await abrir()).toContain(`ya Instituto eqa coordinacion=${coordinacion}`)
  })
})

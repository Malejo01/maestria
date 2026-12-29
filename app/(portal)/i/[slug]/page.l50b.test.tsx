/** L50 · C610 (mayúsculas en la dirección) y C608 (la página del curso sabe si el portal está prendido). */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  leerPortal: vi.fn(),
  viewer: vi.fn(),
  algoGuardado: vi.fn(),
  programaDelPortal: vi.fn(),
  crear: vi.fn(),
  yaTiene: vi.fn(),
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT ${u}`)
  }),
  notFound: vi.fn(() => {
    throw new Error('NOT_FOUND')
  }),
}))
vi.mock('next/navigation', () => ({ permanentRedirect: m.redirect, notFound: m.notFound }))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: m.leerPortal, materiasDelViewerEnElPortal: async () => [], pedidasYaPublicadas: async () => [], tieneAlgoGuardado: m.algoGuardado, programaDelPortal: m.programaDelPortal }))
vi.mock('@/lib/materia-del-programa-server', () => ({ crearMateriaDelPrograma: m.crear, materiaDelProgramaDe: m.yaTiene }))
vi.mock('@/lib/autodidacta-server', () => ({ leerAutodidacta: async () => ({ disponible: true }) }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.viewer }))
vi.mock('@/lib/repaso-server', () => ({ cuantasParaRepasar: vi.fn() }))
vi.mock('@/lib/pedido-de-materia-server', () => ({ elAvisoPuedeSalir: async () => false }))
vi.mock('@/lib/cursos-institucion-server', () => ({
  cursosDisponibles: async () => true,
  cursoDelLink: async () => ({ id: 1, nombre: '1.º A', programa: 'Álgebra', docente: 'Marta', docenteId: 'd', institucion: 'Demo', programaId: 2 }),
  cursoAnteriorDe: vi.fn(),
  materiaEnElCurso: vi.fn(),
}))
const sqlMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import Portada from './page'
import Pedir from './pedir/page'
import Curso from './c/[token]/page'
import { POST } from '@/app/api/i/[slug]/materias/route'
import { PORTAL } from '@/lib/textos'

beforeEach(() => {
  m.leerPortal.mockReset().mockResolvedValue(null)
  m.redirect.mockClear()
  m.viewer.mockReset().mockResolvedValue(null)
  m.algoGuardado.mockReset().mockResolvedValue(false)
  m.programaDelPortal.mockReset().mockResolvedValue({ programa: { id: 3 } })
  m.crear.mockReset().mockResolvedValue({ id: 9, creada: true })
  m.yaTiene.mockReset().mockResolvedValue(null)
})

const props = (slug: string, consulta: Record<string, string> = {}) => ({ params: Promise.resolve({ slug }), searchParams: Promise.resolve(consulta) })

describe('C610 · mayúsculas en la dirección', () => {
  it('redirige a las minúsculas y conserva el paso', async () => {
    await expect(Portada(props('Instituto-Demo', { anio: '2' }))).rejects.toThrow('REDIRECT /i/instituto-demo?anio=2')
    await expect(Pedir(props('Instituto-Demo'))).rejects.toThrow('REDIRECT /i/instituto-demo/pedir')
    expect(m.leerPortal).not.toHaveBeenCalled()
  })

  it('en minúsculas, o si ni así es una dirección válida, no redirige', async () => {
    await expect(Portada(props('instituto-demo'))).rejects.toThrow('NOT_FOUND')
    await expect(Portada(props('A_b'))).rejects.toThrow('NOT_FOUND')
    expect(m.redirect).not.toHaveBeenCalled()
  })
})

describe('C608 · el portal del curso', () => {
  const curso = async () => (await Curso({ params: Promise.resolve({ slug: 'demo', token: 't' }) })).props.conPortal

  it('prendido, apagado o con la lectura caída', async () => {
    m.leerPortal.mockResolvedValueOnce({ slug: 'demo' })
    expect(await curso()).toBe(true)
    expect(await curso()).toBe(false)
    m.leerPortal.mockRejectedValueOnce(new Error('x'))
    expect(await curso()).toBe(false)
  })
})

const invitada = { id: 'guest_1', isGuest: true, displayName: 'Ana', role: 'ALUMNO' }

describe('C606 · el servidor no le crea una materia a una docente', () => {
  const pedir = () => POST(new Request('http://x/api/i/demo/materias', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ programa: 'algebra' }) }), { params: Promise.resolve({ slug: 'demo' }) })

  it('DOCENTE: 403 con el texto de la pantalla, sin crear ni buscar', async () => {
    m.viewer.mockResolvedValue({ id: 'd', isGuest: false, displayName: 'Marta', role: 'DOCENTE' })
    const r = await pedir()
    expect(r.status).toBe(403)
    expect((await r.json()).error).toBe(PORTAL.portada.asiLoVen)
    expect(m.crear).not.toHaveBeenCalled()
    expect(m.yaTiene).not.toHaveBeenCalled()
  })

  it('alumna e invitada siguen igual', async () => {
    for (const quien of [{ ...invitada, id: 'a', isGuest: false }, invitada]) {
      m.viewer.mockResolvedValue(quien)
      expect((await pedir()).status).toBe(200)
    }
  })
})

describe('C604 · materias empezadas en cualquier instituto', () => {
  const practico = async () => {
    m.leerPortal.mockResolvedValue({ id: 1, slug: 'demo', nombre: 'Demo', descripcion: '', carreras: [], materias: 0 })
    return (await Portada(props('demo'))).props.practicoEnOtro
  }

  it('una invitada sin materias acá: se mira en los demás; si la lectura falla, se pregunta igual', async () => {
    m.viewer.mockResolvedValue(invitada)
    expect(await practico()).toBe(false)
    m.algoGuardado.mockResolvedValueOnce(true)
    expect(await practico()).toBe(true)
    expect(m.algoGuardado).toHaveBeenLastCalledWith('guest_1')
    m.algoGuardado.mockRejectedValueOnce(new Error('x'))
    expect(await practico()).toBe(true)
  })

  it('con cuenta no se consulta', async () => {
    m.viewer.mockResolvedValue({ ...invitada, isGuest: false })
    expect(await practico()).toBe(false)
    expect(m.algoGuardado).not.toHaveBeenCalled()
  })
})

describe('C604 · qué cuenta como algo que se pierde', () => {
  it('una materia de cualquier instituto o un grupo activo', async () => {
    const real = await vi.importActual<typeof import('@/lib/portal-institucion-server')>('@/lib/portal-institucion-server')
    sqlMock.mockResolvedValueOnce([{ si: 1 }]).mockResolvedValueOnce([])
    expect(await real.tieneAlgoGuardado('guest_1')).toBe(true)
    expect(await real.tieneAlgoGuardado('guest_1')).toBe(false)
    const consulta = (sqlMock.mock.calls[0][0] as TemplateStringsArray).join('?')
    expect(consulta).toContain("FROM classroom_members m WHERE m.user_id = ? AND m.status = 'active'")
    expect(consulta).toContain('p.institucion_id IS NOT NULL')
    expect(consulta).toContain('UNION ALL')
  })
})

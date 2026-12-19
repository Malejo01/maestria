import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const getAdminViewer = vi.fn()
const getTeacherViewer = vi.fn()
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: () => getAdminViewer(), getTeacherViewer: () => getTeacherViewer() }))
const miInstitucion = vi.fn()
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: (...a: unknown[]) => miInstitucion(...a) }))
const materiasDelInstitutoParaEjemplo = vi.fn()
vi.mock('@/lib/portal-institucion-server', () => ({ materiasDelInstitutoParaEjemplo: (...a: unknown[]) => materiasDelInstitutoParaEjemplo(...a) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

import Pagina from '@/app/(app)/teacher/institucion/seguimiento/page'

const buscar = (nodo: unknown, pred: (n: Record<string, unknown>) => boolean): Record<string, unknown> | null => {
  if (!nodo || typeof nodo !== 'object') return null
  const n = nodo as Record<string, unknown>
  if (pred(n)) return n
  const props = (n.props ?? {}) as { children?: unknown }
  const hijos = Array.isArray(props.children) ? props.children : [props.children]
  for (const h of hijos) {
    const r = buscar(h, pred)
    if (r) return r
  }
  return null
}

const pedir = (i?: string) => Pagina({ searchParams: Promise.resolve(i ? { i } : {}) })

beforeEach(() => {
  process.env.MAESTRIA_PORTAL_INSTITUCION = '1'
  getAdminViewer.mockResolvedValue(null)
  getTeacherViewer.mockResolvedValue({ id: 'd1' })
  miInstitucion.mockResolvedValue(null)
  materiasDelInstitutoParaEjemplo.mockResolvedValue(null)
})
afterEach(() => {
  delete process.env.MAESTRIA_PORTAL_INSTITUCION
  vi.clearAllMocks()
})

describe('BV6 · /teacher/institucion/seguimiento', () => {
  it('sin la variable es un 404 y no consulta nada', async () => {
    delete process.env.MAESTRIA_PORTAL_INSTITUCION
    getAdminViewer.mockResolvedValue({ id: 'a' })
    await expect(pedir()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(getAdminViewer).not.toHaveBeenCalled()
    expect(materiasDelInstitutoParaEjemplo).not.toHaveBeenCalled()
  })

  it('un docente que no integra ninguna institución, o no es coordinación, ve la 404', async () => {
    await expect(pedir()).rejects.toThrow('NEXT_NOT_FOUND')
    miInstitucion.mockResolvedValue({ id: 1, nombre: 'X', rol: 'docente' })
    await expect(pedir()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(materiasDelInstitutoParaEjemplo).not.toHaveBeenCalled()
  })

  it('sin sesión de docente tampoco', async () => {
    getTeacherViewer.mockResolvedValue(null)
    await expect(pedir()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('el admin la ve aunque no integre ninguna institución, con materias ficticias si no hay programas', async () => {
    getAdminViewer.mockResolvedValue({ id: 'a' })
    const pagina = await pedir()
    expect(buscar(pagina, (n) => (n.props as Record<string, unknown> | undefined)?.['data-cartel-ejemplo'] !== undefined)).not.toBeNull()
    const lista = buscar(pagina, (n) => Array.isArray((n.props as { materias?: unknown } | undefined)?.materias))
    expect(((lista!.props as { materias: unknown[] }).materias)).toHaveLength(3)
    expect(materiasDelInstitutoParaEjemplo).toHaveBeenCalledWith({ slug: undefined }, { soloPublicados: false })
  })

  it('el admin pide un instituto con ?i= y ve también los borradores', async () => {
    getAdminViewer.mockResolvedValue({ id: 'a' })
    await pedir('otro')
    expect(materiasDelInstitutoParaEjemplo).toHaveBeenCalledWith({ slug: 'otro' }, { soloPublicados: false })
  })

  it('la coordinación con ?i=otro recibe SU instituto, solo publicados: nunca el otro', async () => {
    miInstitucion.mockResolvedValue({ id: 7, nombre: 'Mío', rol: 'coordinacion' })
    await pedir('otro')
    expect(materiasDelInstitutoParaEjemplo).toHaveBeenCalledTimes(1)
    expect(materiasDelInstitutoParaEjemplo).toHaveBeenCalledWith({ institucionId: 7 }, { soloPublicados: true })
  })

  it('la coordinación la ve y usa los programas de su instituto', async () => {
    miInstitucion.mockResolvedValue({ id: 1, nombre: 'X', rol: 'coordinacion' })
    materiasDelInstitutoParaEjemplo.mockResolvedValue({
      instituto: { slug: 'demo', nombre: 'Instituto Demo' },
      materias: [{ nombre: 'Didáctica', carrera: 'C', anio: 1, unidades: ['U'], temas: ['Tema uno', 'Tema dos'] }],
    })
    const pagina = await pedir('demo')
        const lista = buscar(pagina, (n) => Array.isArray((n.props as { materias?: unknown } | undefined)?.materias))
    const materias = (lista!.props as { materias: { nombre: string }[] }).materias
    expect(materias.map((m) => m.nombre)).toEqual(['Didáctica'])
  })

  it('si la lectura de la base falla, igual muestra el ejemplo con materias ficticias', async () => {
    getAdminViewer.mockResolvedValue({ id: 'a' })
    materiasDelInstitutoParaEjemplo.mockRejectedValue(new Error('base caída'))
    const pagina = await pedir('demo')
    expect(buscar(pagina, (n) => Array.isArray((n.props as { materias?: unknown } | undefined)?.materias))).not.toBeNull()
  })

  it('el admin con ?i= de un instituto que no existe ve el aviso; sin ?i= no', async () => {
    getAdminViewer.mockResolvedValue({ id: 'a' })
    const con = await pedir('no-existe')
    expect(buscar(con, (n) => (n.props as Record<string, unknown> | undefined)?.['data-instituto-no-encontrado'] !== undefined)).not.toBeNull()
    const sin = await pedir()
    expect(buscar(sin, (n) => (n.props as Record<string, unknown> | undefined)?.['data-instituto-no-encontrado'] !== undefined)).toBeNull()
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'

const { viewer, leerMateriaPersonal } = vi.hoisted(() => ({
  viewer: { actual: { id: 'u1', isGuest: false, name: 'Persona De Prueba' } as { id: string; isGuest: boolean; name?: string } | null },
  leerMateriaPersonal: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/autodidacta-server', () => ({ leerMateriaPersonal }))

import { GET } from './route'

const params = (id = '7') => ({ params: Promise.resolve({ id }) })
const pedido = () => new Request('http://localhost:3100/api/autodidacta/7/calendario')
const enDias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
const materia = (extra: Record<string, unknown> = {}) => ({
  id: 7, nombre: 'Biología', fechaExamen: enDias(20), unidades: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Mitocondria' }] }], portal: null, ...extra,
})

beforeEach(() => {
  vi.clearAllMocks()
  viewer.actual = { id: 'u1', isGuest: false, name: 'Persona De Prueba' }
  leerMateriaPersonal.mockResolvedValue(materia())
})

describe('/api/autodidacta/[id]/calendario (CG1)', () => {
  it('la dueña: 200 con los tres encabezados y el archivo', async () => {
    const res = await GET(pedido(), params())
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('text/calendar; charset=utf-8')
    expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="maestria-examen-7.ics"')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    const ics = await res.text()
    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).toContain('URL:http://localhost:3100/autodidacta/7')
    expect(ics.split('BEGIN:VEVENT').length - 1).toBe(2)
    expect(leerMateriaPersonal.mock.calls[0].slice(0, 2)).toEqual(['u1', 7])
  })

  it('el archivo no lleva el nombre de la persona ni ningún tema', async () => {
    const ics = await (await GET(pedido(), params())).text()
    expect(ics).not.toContain('Lucía')
    expect(ics).not.toContain('Mitocondria')
  })

  it('sin sesión o invitado: 401 y no consulta nada', async () => {
    viewer.actual = null
    expect((await GET(pedido(), params())).status).toBe(401)
    viewer.actual = { id: 'g', isGuest: true }
    expect((await GET(pedido(), params())).status).toBe(401)
    expect(leerMateriaPersonal).not.toHaveBeenCalled()
  })

  it('ajena, archivada o inexistente (la lectura da null): 404', async () => {
    leerMateriaPersonal.mockResolvedValue(null)
    expect((await GET(pedido(), params())).status).toBe(404)
  })

  it('sin fecha (la del portal no la tiene): 404', async () => {
    leerMateriaPersonal.mockResolvedValue(materia({ fechaExamen: null }))
    expect((await GET(pedido(), params())).status).toBe(404)
  })

  it('con el examen pasado: 404; el día del examen todavía se puede', async () => {
    leerMateriaPersonal.mockResolvedValue(materia({ fechaExamen: enDias(-3) }))
    expect((await GET(pedido(), params())).status).toBe(404)
  })

  it('un id que no es un entero positivo: 400 y no consulta nada', async () => {
    for (const id of ['abc', '0', '-3', '7.5']) expect((await GET(pedido(), params(id))).status).toBe(400)
    expect(leerMateriaPersonal).not.toHaveBeenCalled()
  })

  it('un fallo de la base: 500', async () => {
    leerMateriaPersonal.mockRejectedValue(new Error('boom'))
    expect((await GET(pedido(), params())).status).toBe(500)
  })
})

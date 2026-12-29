import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  viewer: { actual: { id: 'alu-1', isGuest: false } as { id: string; isGuest: boolean } | null },
  disponibles: vi.fn(),
  salir: vi.fn(),
  cambiar: vi.fn(),
  leer: vi.fn(),
  comoTeVe: vi.fn(),
  sugerencia: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, salir: m.salir, cambiarConsentimientoDelCurso: m.cambiar, leerComoTeVeTuDocente: m.comoTeVe, sugerenciaParaLaMateria: m.sugerencia }))
vi.mock('@/lib/progreso-compartido-server', () => ({ leerConsentimiento: m.leer }))

import { CURSOS_INSTITUTO } from '@/lib/textos'
import { DELETE, GET, PUT } from './route'

const params = (id = '70') => ({ params: Promise.resolve({ id }) })
const put = (cuerpo: unknown, id = '70') => PUT(new Request('http://x', { method: 'PUT', body: JSON.stringify(cuerpo) }), params(id))
const del = (id = '70') => DELETE(new Request('http://x', { method: 'DELETE' }), params(id))
const get = (id = '70') => GET(new Request('http://x'), params(id))

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = { id: 'alu-1', isGuest: false }
  m.disponibles.mockResolvedValue(true)
  m.salir.mockResolvedValue(true)
  m.comoTeVe.mockResolvedValue(null)
  m.sugerencia.mockResolvedValue(null)
  m.cambiar.mockResolvedValue({ compartir: true, compartidoEn: 'x', retiradoEn: null })
  m.leer.mockResolvedValue({ vigente: false, compartidoEn: null, retiradoEn: null, curso: { id: 4, nombre: 'Análisis I', docente: 'Ana Docente' } })
})

describe('/api/autodidacta/[id]/curso (BZ2)', () => {
  it('la válvula: GET, PUT y DELETE dan 404 con cualquier llave apagada, sin tocar nada', async () => {
    m.disponibles.mockResolvedValue(false)
    expect((await get()).status).toBe(404)
    expect((await put({ compartir: true })).status).toBe(404)
    expect((await del()).status).toBe(404)
    expect(m.leer).not.toHaveBeenCalled()
    expect(m.cambiar).not.toHaveBeenCalled()
    expect(m.salir).not.toHaveBeenCalled()
  })
  it('sin sesión o invitado: 401 y no escribe', async () => {
    for (const quien of [null, { id: 'g', isGuest: true }]) {
      m.viewer.actual = quien
      expect((await get()).status).toBe(401)
      expect((await put({ compartir: true })).status).toBe(401)
      expect((await del()).status).toBe(401)
    }
    expect(m.cambiar).not.toHaveBeenCalled()
    expect(m.salir).not.toHaveBeenCalled()
  })
  it('GET: el curso con lo que se comparte hoy; sin curso, { curso: null }', async () => {
    expect(await (await get()).json()).toEqual({ curso: { nombre: 'Análisis I', docente: 'Ana Docente' }, compartir: false, respondio: false })
    expect(m.leer).toHaveBeenCalledWith('alu-1', 70)
    m.leer.mockResolvedValue({ vigente: false, compartidoEn: null, retiradoEn: null, curso: null })
    expect(await (await get()).json()).toEqual({ curso: null })
  })
  it('PUT cambia el consentimiento hacia la docente, con el id de la sesión', async () => {
    expect(await (await put({ compartir: true })).json()).toEqual({ compartir: true })
    expect(m.cambiar).toHaveBeenCalledWith('alu-1', 70, true, undefined)
  })
  it('L40-d: pasa la versión del texto que mostró la tarjeta; si ya no vale, 409 con el texto y un código', async () => {
    await put({ compartir: true, version: 'curso-2026-12-v1' })
    expect(m.cambiar).toHaveBeenCalledWith('alu-1', 70, true, 'curso-2026-12-v1')
    m.cambiar.mockResolvedValue('texto_cambio')
    const r = await put({ compartir: true, version: 'curso-2026-12-v1' })
    expect(r.status).toBe(409)
    expect(await r.json()).toEqual({ error: CURSOS_INSTITUTO.consentimiento.textoCambio, codigo: 'texto_cambio' })
  })
  it('IDOR: una materia ajena o una materia sin curso (o con el curso cerrado): el mismo 404 vacío en GET, PUT y DELETE', async () => {
    m.leer.mockResolvedValue(null)
    m.cambiar.mockResolvedValue('ajena')
    m.salir.mockResolvedValue(false)
    for (const r of [await get(), await put({ compartir: true }), await del()]) {
      expect(r.status).toBe(404)
      expect(await r.text()).toBe('')
    }
    m.cambiar.mockResolvedValue('sin_curso')
    const sinCurso = await put({ compartir: true })
    expect(sinCurso.status).toBe(404)
    expect(await sinCurso.text()).toBe('')
  })
  it('DELETE: sale del curso', async () => {
    expect(await (await del()).json()).toEqual({ ok: true })
    expect(m.salir).toHaveBeenCalledWith('alu-1', 70)
  })
  it.each([[{}], [{ compartir: 'si' }], [{ compartir: 1 }], [{ compartir: true, userId: 'otra' }]])('Zod · PUT %j: 400', async (c) => {
    expect((await put(c)).status).toBe(400)
    expect(m.cambiar).not.toHaveBeenCalled()
  })
  it.each(['abc', '0', '-1', '7.5', '3000000000'])('un id que no existe (%s): 404 sin consultar', async (id) => {
    expect((await get(id)).status).toBe(404)
    expect((await put({ compartir: true }, id)).status).toBe(404)
    expect((await del(id)).status).toBe(404)
    expect(m.cambiar).not.toHaveBeenCalled()
  })
})

describe('/api/autodidacta/[id]/curso · CG5 «Así te ve tu docente»', () => {
  const FILA = { materiaId: 70, nombre: 'Ana Alumna', practicas: 0, tramo: 'sin_actividad', bien: 0, regular: 0, flojos: 0, temas: [] }
  const conCurso = (activo: boolean) => ({ vigente: false, compartidoEn: null, retiradoEn: null, curso: { id: 4, nombre: 'Análisis I', docente: 'Ana Docente', activo } })

  it('GET suma comoTeVe (la fila de leerComoTeVeTuDocente) con la persona de la sesión, también sin compartir', async () => {
    m.leer.mockResolvedValue(conCurso(true))
    m.comoTeVe.mockResolvedValue(FILA)
    const cuerpo = await (await get()).json()
    expect(cuerpo.comoTeVe).toEqual(FILA)
    expect(cuerpo.compartir).toBe(false)
    expect(m.comoTeVe).toHaveBeenCalledWith('alu-1', 70)
  })
  it('sin fila (programa que ya no cumple), no hay clave comoTeVe', async () => {
    m.leer.mockResolvedValue(conCurso(true))
    expect(Object.keys(await (await get()).json())).not.toContain('comoTeVe')
  })
  it('curso cerrado o sin docente, o sin curso: ni se calcula', async () => {
    m.leer.mockResolvedValue(conCurso(false))
    m.comoTeVe.mockResolvedValue(FILA)
    expect(Object.keys(await (await get()).json())).not.toContain('comoTeVe')
    m.leer.mockResolvedValue({ vigente: false, compartidoEn: null, retiradoEn: null, curso: null })
    expect(await (await get()).json()).toEqual({ curso: null })
    expect(m.comoTeVe).not.toHaveBeenCalled()
  })
  it('invitado 401, ajena 404 y variable apagada 404, sin calcular nada', async () => {
    m.viewer.actual = { id: 'g', isGuest: true }
    expect((await get()).status).toBe(401)
    m.viewer.actual = { id: 'alu-1', isGuest: false }
    m.leer.mockResolvedValue(null)
    expect((await get()).status).toBe(404)
    m.disponibles.mockResolvedValue(false)
    expect((await get()).status).toBe(404)
    expect(m.comoTeVe).not.toHaveBeenCalled()
  })
  it('lo que sale no trae nada de otros: solo las claves de la fila propia', async () => {
    m.leer.mockResolvedValue(conCurso(true))
    m.comoTeVe.mockResolvedValue(FILA)
    const cuerpo = await (await get()).json()
    expect(Object.keys(cuerpo).sort()).toEqual(['comoTeVe', 'compartir', 'curso', 'respondio'])
    expect(JSON.stringify(cuerpo)).not.toMatch(/comparten|fecha|alumnos/i)
  })
})

describe('GET suma la sugerencia de la docente (CI3)', () => {
  const SUGERENCIA = { temas: ['Límites', 'Derivadas'], hasta: '2026-12-27T15:00:00.000Z' }
  it('la manda con la persona de la sesión, también sin compartir', async () => {
    m.leer.mockResolvedValue({ vigente: false, compartidoEn: null, retiradoEn: null, curso: { id: 4, nombre: 'Análisis I', docente: 'Ana Docente', activo: true } })
    m.sugerencia.mockResolvedValue(SUGERENCIA)
    const cuerpo = await (await get()).json()
    expect(cuerpo.sugerencia).toEqual(SUGERENCIA)
    expect(cuerpo.compartir).toBe(false)
    expect(m.sugerencia).toHaveBeenCalledWith('alu-1', 70)
  })
  it('compartiendo, la misma', async () => {
    m.leer.mockResolvedValue({ vigente: true, compartidoEn: 'x', retiradoEn: null, curso: { id: 4, nombre: 'Análisis I', docente: 'Ana Docente', activo: true } })
    m.sugerencia.mockResolvedValue(SUGERENCIA)
    expect((await (await get()).json()).sugerencia).toEqual(SUGERENCIA)
  })
  it('sin sugerencia, sin curso o con el curso inactivo: no hay clave', async () => {
    m.leer.mockResolvedValue({ vigente: false, compartidoEn: null, retiradoEn: null, curso: { id: 4, nombre: 'Análisis I', docente: 'Ana Docente', activo: true } })
    expect(Object.keys(await (await get()).json())).not.toContain('sugerencia')
    m.leer.mockResolvedValue({ curso: null })
    expect(Object.keys(await (await get()).json())).not.toContain('sugerencia')
    m.sugerencia.mockResolvedValue(SUGERENCIA)
    m.leer.mockResolvedValue({ vigente: false, compartidoEn: null, retiradoEn: null, curso: { id: 4, nombre: 'Análisis I', docente: 'Ana Docente', activo: false } })
    expect(Object.keys(await (await get()).json())).not.toContain('sugerencia')
  })
  it('si leer la sugerencia falla, la tarjeta del curso sigue', async () => {
    m.leer.mockResolvedValue({ vigente: false, compartidoEn: null, retiradoEn: null, curso: { id: 4, nombre: 'Análisis I', docente: 'Ana Docente', activo: true } })
    m.sugerencia.mockRejectedValue(new Error('x'))
    const r = await get()
    expect(r.status).toBe(200)
    expect((await r.json()).curso.nombre).toBe('Análisis I')
  })
})

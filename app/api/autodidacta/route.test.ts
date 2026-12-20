import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * E1 · Las rutas del modo autodidacta: hace falta una cuenta (el invitado no
 * entra), la materia se crea sin declarar la edad (BO2), y la
 * materia de otro no se ve ni recibe resultados.
 */
const { viewer, servidor } = vi.hoisted(() => ({
  viewer: { actual: { id: 'sofia', isGuest: false } as { id: string; isGuest: boolean } | null },
  servidor: {
    leerAutodidacta: vi.fn(),
    crearMateriaPersonal: vi.fn(),
    leerMateriaPersonal: vi.fn(),
    guardarResultado: vi.fn(),
  },
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.actual }))
vi.mock('@/lib/autodidacta-server', () => servidor)
// CQ1: el cobro del diagnóstico tiene su propio test (`[id]/uso` y `[id]/resultados`); acá solo importa que la materia ajena da 404.
vi.mock('@/lib/cobro-del-diagnostico-server', () => ({
  esMateriaPersonalDe: async () => true,
  cobroEsValido: async () => true,
  cobrarDiagnosticoUnaVez: async () => true,
}))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: vi.fn(async () => 'materias') }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET } from './route'
import { POST as crear } from './materias/route'
import { GET as leerMateria } from './[id]/route'
import { POST as guardar } from './[id]/resultados/route'

const json = (body: unknown) => new Request('http://localhost:3000/api/autodidacta', { method: 'POST', body: JSON.stringify(body) })
const conId = (id: string) => ({ params: Promise.resolve({ id }) })
/** Una fecha a `dias` días de hoy (la ruta no acepta fechas pasadas ni a más de dos años). */
const enDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)
const MATERIA = {
  nombre: 'Antropología',
  fechaExamen: enDias(30),
  unidades: [{ name: 'Unidad 1', topics: [{ name: 'Cultura' }] }],
}

beforeEach(() => {
  vi.clearAllMocks()
  viewer.actual = { id: 'sofia', isGuest: false }
  servidor.leerAutodidacta.mockResolvedValue({ disponible: true, materias: [] })
  servidor.crearMateriaPersonal.mockResolvedValue(51)
})

describe('modo autodidacta: quién entra', () => {
  it('sin cuenta o como invitado: 401 en todas', async () => {
    for (const actual of [null, { id: 'guest-1', isGuest: true }]) {
      viewer.actual = actual
      expect((await GET()).status).toBe(401)
      expect((await crear(json(MATERIA))).status).toBe(401)
      expect((await leerMateria(json({}), conId('51'))).status).toBe(401)
      expect((await guardar(json({ tipo: 'practica', porTema: [] }), conId('51'))).status).toBe(401)
    }
    expect(servidor.crearMateriaPersonal).not.toHaveBeenCalled()
    expect(servidor.guardarResultado).not.toHaveBeenCalled()
  })

  it('BO2 · ya no hay declaración al entrar: la ruta no acepta POST', async () => {
    const modulo = (await import('./route')) as Record<string, unknown>
    expect(modulo.POST).toBeUndefined()
  })
})

describe('crear la materia personal', () => {
  it('BO2 · sin haber declarado nada (sin mayor_de_18_el) la crea igual: la declaración se pide al pagar', async () => {
    servidor.leerAutodidacta.mockResolvedValue({ disponible: true, materias: [] })
    const res = await crear(json(MATERIA))
    expect(res.status).toBe(200)
    expect(servidor.crearMateriaPersonal).toHaveBeenCalledTimes(1)
  })

  it('sin la migración 040: 409', async () => {
    servidor.leerAutodidacta.mockResolvedValue({ disponible: false, materias: [] })
    expect((await crear(json(MATERIA))).status).toBe(409)
  })

  it('sin fecha o sin temario: 400', async () => {
    expect((await crear(json({ ...MATERIA, fechaExamen: '10/12' }))).status).toBe(400)
    expect((await crear(json({ ...MATERIA, unidades: [] }))).status).toBe(400)
  })

  it('LS270 · la fecha del examen tiene que ser real, de hoy en adelante y a menos de dos años (de eso depende hasta cuándo vale el pase)', async () => {
    for (const fechaExamen of ['2099-12-31', enDias(800), enDias(-3), '2026-02-31', '2026-13-45', '0001-01-01', '9999-12-31']) {
      const res = await crear(json({ ...MATERIA, fechaExamen }))
      expect(res.status, fechaExamen).toBe(400)
    }
    expect(servidor.crearMateriaPersonal).not.toHaveBeenCalled()
    expect((await crear(json({ ...MATERIA, fechaExamen: enDias(700) }))).status).toBe(200)
  })

  it('LS270 · el borde del día: a la 1:00 UTC (22:00 del día anterior en Argentina) «hoy» es el día argentino: hoy da 200 y ayer da 400', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2026-12-12T01:00:00Z'))
      expect((await crear(json({ ...MATERIA, fechaExamen: '2026-12-11' }))).status).toBe(200)
      expect((await crear(json({ ...MATERIA, fechaExamen: '2026-12-10' }))).status).toBe(400)
    } finally {
      vi.useRealTimers()
    }
  })

  it('con todo: la crea a nombre de quien pide', async () => {
    const res = await crear(json(MATERIA))
    expect(await res.json()).toEqual({ id: 51 })
    expect(servidor.crearMateriaPersonal).toHaveBeenCalledWith('sofia', expect.objectContaining({ nombre: 'Antropología', fechaExamen: MATERIA.fechaExamen }), { conTope: 5 })
  })
})

describe('la materia de otro', () => {
  it('no se lee: 404', async () => {
    servidor.leerMateriaPersonal.mockResolvedValue(null)
    expect((await leerMateria(json({}), conId('99'))).status).toBe(404)
    expect(servidor.leerMateriaPersonal).toHaveBeenCalledWith('sofia', 99, expect.any(Date), { invitado: false })
  })

  it('no recibe resultados: 404', async () => {
    servidor.guardarResultado.mockResolvedValue(false)
    const res = await guardar(json({ tipo: 'diagnostico', porTema: [{ tema: 'Cultura', correctas: 1, total: 1 }], nota: 10, cobro: { emitidoEn: Date.now(), firma: 'x' } }), conId('99'))
    expect(res.status).toBe(404)
  })

  it('LS270 · un resultado mal formado no se guarda: tipo desconocido, nota fuera de 0 a 10, total 0, temas de más o de largo imposible, id raro', async () => {
    const tema = { tema: 'Cultura', correctas: 1, total: 2 }
    const cuerpos = [
      { tipo: 'examen', porTema: [tema] },
      { tipo: 'practica', porTema: [tema], nota: 11 },
      { tipo: 'practica', porTema: [tema], nota: -1 },
      { tipo: 'practica', porTema: [{ ...tema, total: 0 }] },
      { tipo: 'practica', porTema: [{ ...tema, correctas: -1 }] },
      { tipo: 'practica', porTema: [{ ...tema, tema: '' }] },
      { tipo: 'practica', porTema: [{ ...tema, tema: 'a'.repeat(301) }] },
      { tipo: 'practica', porTema: Array.from({ length: 61 }, () => tema) },
      { porTema: [tema] },
    ]
    for (const cuerpo of cuerpos) expect((await guardar(json(cuerpo), conId('51'))).status, JSON.stringify(cuerpo).slice(0, 60)).toBe(400)
    for (const id of ['abc', '0', '-2', '1.5']) expect((await guardar(json({ tipo: 'practica', porTema: [tema] }), conId(id))).status).toBe(400)
    expect(servidor.guardarResultado).not.toHaveBeenCalled()
  })

  it('LS270 · el resultado se guarda con el id de la sesión: un userId en el cuerpo se ignora', async () => {
    servidor.guardarResultado.mockResolvedValue(true)
    await guardar(json({ tipo: 'practica', porTema: [{ tema: 'Cultura', correctas: 1, total: 2 }], userId: 'otra', programId: 7 }), conId('51'))
    expect(servidor.guardarResultado).toHaveBeenCalledWith('sofia', 51, 'practica', expect.any(Array), null)
  })

  it('un resultado imposible (más correctas que preguntas) no se guarda', async () => {
    const res = await guardar(json({ tipo: 'practica', porTema: [{ tema: 'Cultura', correctas: 3, total: 2 }] }), conId('51'))
    expect(res.status).toBe(400)
    expect(servidor.guardarResultado).not.toHaveBeenCalled()
  })
})

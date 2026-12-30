import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Todo ficticio. La IA va simulada: ningún modelo real se construye ni se llama.
const { viewer, sqlMock, generarTema, obtenerPrograma, modelo, capturar } = vi.hoisted(() => ({
  viewer: { actual: null as null | { id: string; email: string | null; isGuest: boolean } },
  sqlMock: vi.fn(),
  generarTema: vi.fn(),
  obtenerPrograma: vi.fn(),
  modelo: { proveedor: 'anthropic' as 'anthropic' | 'google' },
  capturar: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.actual }))
vi.mock('@/lib/db', () => ({ sql: Object.assign(sqlMock, { query: async () => [] }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: capturar }))
vi.mock('@/lib/programas-compartidos-server', () => ({ obtenerPrograma }))
vi.mock('@/lib/modelos-ia', () => ({
  modeloPara: () => ({ proveedor: modelo.proveedor }),
  idModeloPara: () => 'claude-haiku-5-5',
}))
vi.mock('@/lib/programas-compartidos-banco-server', async (importar) => ({
  ...(await importar<typeof import('@/lib/programas-compartidos-banco-server')>()),
  generarTemaConIA: generarTema,
}))

import { armarVistaDelBanco } from '@/lib/programas-compartidos-banco'
import { costosDelBanco, olvidarLa080, stockCompletoDelPrograma, stockDelPrograma } from '@/lib/programas-compartidos-banco-server'
import { BANCO_DEL_PROGRAMA as T } from '@/lib/textos'
import { PATCH, POST, maxDuration } from './route'

const PROGRAMA = {
  id: 7,
  slug: 'ficticio',
  nombre: 'Materia ficticia',
  carrera: '',
  nivel: 'Superior',
  anio: 1,
  estado: 'publicado',
  temario: [
    { id: 'u-1', name: 'Límites', topics: [{ id: 'u-1-t-1', name: 'Tema A' }] },
    { id: 'u-2', name: 'Derivadas', topics: [{ id: 'u-2-t-1', name: 'Tema C' }] },
  ],
}

let lotesCorriendo = false
let gastadoEn24h = 0
let escrituras: { sql: string; valores: unknown[] }[] = []

function baseSimulada() {
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?')
    escrituras.push({ sql: q, valores })
    if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
    if (q.includes('AS guest_spent')) return [{ spent: gastadoEn24h, guest_spent: 0 }]
    if (q.includes('FROM programas_compartidos')) return [{ institucion_id: 3 }]
    if (q.includes('INSERT INTO banco_programa_lotes')) {
      if (lotesCorriendo) throw Object.assign(new Error('duplicate key'), { code: '23505' })
      return [{ id: 11 }]
    }
    if (q.includes('GROUP BY')) return []
    if (q.includes('SELECT tema_clave, firma_numerica')) return []
    if (q.includes('INSERT INTO banco_programa_preguntas')) return (valores[7] as string[]).map((_, i) => ({ id: i + 1 }))
    return []
  })
}

const pedido = (cuerpo: unknown, metodo = 'POST') => new Request('http://x/api/admin/programas/ficticio/banco', { method: metodo, body: JSON.stringify(cuerpo) })
const params = (clave = 'ficticio') => ({ params: Promise.resolve({ clave }) })
const post = (cuerpo: unknown) => POST(pedido(cuerpo), params())
const iaLlamada = () => generarTema.mock.calls.length > 0

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa080()
  vi.stubEnv('ADMIN_EMAILS', 'admin@ejemplo.test')
  vi.stubEnv('MAESTRIA_BANCO_DEL_PROGRAMA', '1')
  vi.stubEnv('MAESTRIA_BANCO_TOPE_USD_POR_LOTE', '0.5')
  viewer.actual = { id: 'admin-ficticio', email: 'admin@ejemplo.test', isGuest: false }
  modelo.proveedor = 'anthropic'
  lotesCorriendo = false
  gastadoEn24h = 0
  vi.stubEnv('AI_DAILY_BUDGET_USD', '')
  escrituras = []
  obtenerPrograma.mockResolvedValue(PROGRAMA)
  baseSimulada()
  generarTema.mockResolvedValue({ preguntas: [], descartadas: 0 })
})
afterEach(() => vi.unstubAllEnvs())

describe('POST /api/admin/programas/[clave]/banco (COM2g)', () => {
  it('maxDuration es 300', () => {
    expect(maxDuration).toBe(300)
  })

  it('403 si no sos admin: sin sesión, con una cuenta común o como invitado, y no se toca nada', async () => {
    for (const quien of [null, { id: 'u1', email: 'alumna@ejemplo.test', isGuest: false }, { id: 'g1', email: null, isGuest: true }]) {
      viewer.actual = quien
      const res = await post({ unidad: 1, estimadoVisto: 1 })
      expect(res.status).toBe(403)
    }
    expect(sqlMock).not.toHaveBeenCalled()
    expect(iaLlamada()).toBe(false)
  })

  it('400 si falta estimadoVisto, o si no es un número, o si la unidad no es válida', async () => {
    for (const cuerpo of [{ unidad: 1 }, { unidad: 1, estimadoVisto: 'mucho' }, { unidad: 1, estimadoVisto: -1 }, { estimadoVisto: 1 }, { unidad: 0, estimadoVisto: 1 }, { unidad: 1.5, estimadoVisto: 1 }]) {
      const res = await post(cuerpo)
      expect(res.status, JSON.stringify(cuerpo)).toBe(400)
    }
    expect((await POST(new Request('http://x', { method: 'POST', body: 'no es json' }), params())).status).toBe(400)
    expect(iaLlamada()).toBe(false)
    expect(escrituras.some((e) => e.sql.includes('INSERT INTO banco_programa_lotes'))).toBe(false)
  })

  it('sin la variable del tope no hay armado: 404, sin abrir lote ni llamar a la IA', async () => {
    vi.stubEnv('MAESTRIA_BANCO_TOPE_USD_POR_LOTE', '')
    const res = await post({ unidad: 1, estimadoVisto: 1 })
    expect(res.status).toBe(404)
    expect(iaLlamada()).toBe(false)
  })

  it('sin MAESTRIA_BANCO_DEL_PROGRAMA o sin la 080: 404', async () => {
    vi.stubEnv('MAESTRIA_BANCO_DEL_PROGRAMA', '')
    expect((await post({ unidad: 1, estimadoVisto: 1 })).status).toBe(404)
    vi.stubEnv('MAESTRIA_BANCO_DEL_PROGRAMA', '1')
    olvidarLa080()
    sqlMock.mockImplementation(async () => [{ preguntas: null, servidas: null, lotes: null }])
    expect((await post({ unidad: 1, estimadoVisto: 1 })).status).toBe(404)
    expect(iaLlamada()).toBe(false)
  })

  it('L13.3 · responde el desglose de lo descartado y cuánto fue después de verificar', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const desglose = { verificador: 2, vencido: 1, dedup: 1, bw0: 0, tipoNoPedido: 0, reglas: 0, yaEnElBanco: 0, sobrante: 0, otros: 0 }
    generarTema.mockResolvedValue({ preguntas: [], descartadas: 4, desglose, despuesDeVerificar: 3 })
    const res = await post({ unidad: 1, estimadoVisto: 1000 })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ descartadas: 4, desglose, despuesDeVerificar: 3 })
  })

  it('409 con un lote «corriendo» del mismo programa (el índice único de la 080), sin llamar a la IA', async () => {
    lotesCorriendo = true
    const res = await post({ unidad: 1, estimadoVisto: 1000 })
    expect(res.status).toBe(409)
    expect((await res.json()).codigo).toBe('lote_corriendo')
    expect(iaLlamada()).toBe(false)
  })

  it('se niega con Gemini (la tanda lo tiene en USD 0): nada se abre ni se llama', async () => {
    modelo.proveedor = 'google'
    const res = await post({ unidad: 1, estimadoVisto: 1000 })
    expect(res.status).toBe(503)
    // Borrador L63: no hubo llamada a ninguna IA, así que no dice que «rechazó».
    expect((await res.clone().json()).error).toBe('No se armó el banco y no se gastó nada: con la configuración actual no se usaría Claude. Revisá la clave y los modelos de IA.')
    expect(iaLlamada()).toBe(false)
    expect(escrituras.some((e) => e.sql.includes('INSERT INTO banco_programa_lotes'))).toBe(false)
  })

  it('si el estimado de ahora es mayor que el que vio, no gasta: 409 con el estimado nuevo', async () => {
    const res = await post({ unidad: 1, estimadoVisto: 0.000001 })
    expect(res.status).toBe(409)
    expect((await res.json()).codigo).toBe('estimado_cambio')
    expect(iaLlamada()).toBe(false)
  })

  it('L12.1 · estima sobre lo que falta y calibra con los lotes de este programa', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = partes.join('?')
      escrituras.push({ sql: q, valores })
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      if (q.includes('FROM programas_compartidos')) return [{ institucion_id: 3 }]
      if (q.includes('FROM banco_programa_lotes l')) return [{ programa_id: 7, gastado: 1, preguntas_nuevas: 100 }]
      if (q.includes('GROUP BY tema_clave')) return [{ tema_clave: 'tema a', tema_nombre: 'Tema A', unidad_clave: 'limites', activas: 12 }]
      return []
    })
    const res = await post({ unidad: 1, estimadoVisto: 0.000001 })
    expect(res.status).toBe(409)
    // Faltan 3 de 15, a USD 0,01 por pregunta y 1,2 veces en el caso caro.
    expect((await res.json()).p90Usd).toBeCloseTo(3 * 0.01 * 1.2, 8)
    const calibrar = escrituras.find((e) => e.sql.includes('FROM banco_programa_lotes l'))
    expect(calibrar?.valores).toEqual([10, 'claude-haiku-5-5', 'claude-haiku-5-5', 7, 20])
  })

  it('L31-d: con activas no aptas, la pantalla y el POST cuentan el mismo stock y no hay 409', async () => {
    const mc = (question: string) => ({ type: 'multiple_choice', question, options: ['a1', 'b2', 'c3', 'd4'], correctAnswer: 1, explanation: 'porque sí' })
    const preguntas = [
      ...Array.from({ length: 6 }, (_, i) => mc(`¿Cuál es la capital del país número ${i + 1}?`)),
      ...Array.from({ length: 6 }, () => mc('¿Cuál es la palabra subrayada?')),
    ]
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = partes.join('?')
      escrituras.push({ sql: q, valores })
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      if (q.includes('FROM programas_compartidos')) return [{ institucion_id: 3 }]
      if (q.includes('AS guest_spent')) return [{ spent: 0, guest_spent: 0 }]
      if (q.includes('FROM banco_programa_lotes l')) return [{ programa_id: 7, gastado: 1, preguntas_nuevas: 100 }]
      if (q.includes('INSERT INTO banco_programa_lotes')) return [{ id: 11 }]
      if (q.includes('GROUP BY tema_clave')) return [{ tema_clave: 'tema a', tema_nombre: 'Tema A', unidad_clave: 'limites', activas: 12, retiradas: 0, preguntas }]
      return []
    })
    const pantalla = await stockCompletoDelPrograma(7)
    const ruta = await stockDelPrograma(7)
    expect(pantalla.map((s) => s.activas)).toEqual([6])
    expect(ruta.map((s) => s.activas)).toEqual([6])

    const costos = await costosDelBanco({ generacion: 'claude-haiku-5-5', verificador: 'claude-haiku-5-5' }, 7)
    const vista = armarVistaDelBanco({ temario: PROGRAMA.temario, stock: pantalla, preguntas: [], costos })
    const res = await post({ unidad: 1, estimadoVisto: vista.unidades[0].estimado!.p90Usd })
    expect(res.status).toBe(200)
    expect(iaLlamada()).toBe(true)
  })

  it('con la IA simulada corta en el tope de la variable y anota banco_programa en ai_usage_log', async () => {
    vi.stubEnv('MAESTRIA_BANCO_TOPE_USD_POR_LOTE', '0.05')
    let llamadas = 0
    generarTema.mockImplementation(async ({ ctx }: { ctx: { señal: AbortSignal; cobrar: (l: unknown) => number } }) => {
      while (!ctx.señal.aborted && llamadas < 20) {
        llamadas++
        ctx.cobrar({ uso: 'generar_cuestionario', modelo: 'claude-haiku-5-5', entrada: 1_000_000, salida: 100_000, ok: true })
      }
      return { preguntas: [], descartadas: 0 }
    })
    const res = await post({ unidad: 1, estimadoVisto: 1000 })
    expect(res.status).toBe(200)
    const cuerpo = await res.json()
    expect(cuerpo.estado).toBe('cortado')
    expect(llamadas).toBe(1) // la primera llamada ya pasa el tope: ninguna más
    expect(cuerpo.gastadoUsd).toBeGreaterThanOrEqual(0.05)
    const usos = escrituras.filter((e) => e.sql.includes('INSERT INTO ai_usage_log'))
    expect(usos).toHaveLength(1)
    expect(usos[0].valores).toContain('banco_programa')
    expect(usos[0].valores).toContain('admin-ficticio')
    // El lote se abre con el tope de la variable y se cierra «cortado».
    const apertura = escrituras.find((e) => e.sql.includes('INSERT INTO banco_programa_lotes'))
    expect(apertura?.valores).toContain(0.05)
    const cierre = escrituras.find((e) => e.sql.includes('UPDATE banco_programa_lotes') && e.valores.includes('cortado'))
    expect(cierre?.valores).toContain('cortado')
  })

  it('antes de abrir el lote pasa a «fallido» los «corriendo» de este programa con más de 15 minutos', async () => {
    const res = await post({ unidad: 1, estimadoVisto: 1000 })
    expect(res.status).toBe(200)
    const rescate = escrituras.findIndex((e) => e.sql.includes('UPDATE banco_programa_lotes') && e.sql.includes("'fallido'"))
    const apertura = escrituras.findIndex((e) => e.sql.includes('INSERT INTO banco_programa_lotes'))
    expect(rescate).toBeGreaterThan(-1)
    expect(rescate).toBeLessThan(apertura)
    expect(escrituras[rescate].sql).toMatch(/estado = 'corriendo'/)
    expect(escrituras[rescate].sql).toMatch(/programa_id/)
    expect(escrituras[rescate].valores).toContain(7) // el programa
    expect(escrituras[rescate].valores).toContain(15) // MINUTOS_PARA_RESCATAR_UN_LOTE
  })

  it('un lote que termina devuelve «terminado» y suma las preguntas que entraron', async () => {
    generarTema.mockResolvedValue({
      preguntas: [{ unidadNombre: 'Límites', temaNombre: 'Tema A', pregunta: { type: 'multiple_choice', question: '¿Cuánto es 3 más 4?', options: ['5', '6', '7', '8'], correctAnswer: 2, explanation: 'porque sí' }, verificacion: 'ok', modelo: 'claude-haiku-5-5' }],
      descartadas: 0,
    })
    const res = await post({ unidad: 1, estimadoVisto: 1000 })
    expect(res.status).toBe(200)
    const cuerpo = await res.json()
    expect(cuerpo).toMatchObject({ estado: 'terminado', preguntasNuevas: 1 })
    expect(typeof cuerpo.faltan).toBe('number')
  })
})

describe('POST: un error que no mienta y el margen del día (L9)', () => {
  const abrioLote = () => escrituras.some((e) => e.sql.includes('INSERT INTO banco_programa_lotes'))

  it('si armarLote tira después de cobrar: 500 «sin_saber», y el lote queda «fallido» con lo gastado', async () => {
    generarTema.mockImplementation(async ({ ctx }: { ctx: { cobrar: (l: unknown) => number } }) => {
      ctx.cobrar({ uso: 'generar_cuestionario', modelo: 'claude-haiku-5-5', entrada: 10_000, salida: 1_000, ok: true })
      throw new Error('se rompió después de gastar')
    })
    const res = await post({ unidad: 1, estimadoVisto: 1000 })
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: T.errores.sinSaber, codigo: 'sin_saber' })
    const cierre = escrituras.find((e) => e.sql.includes('UPDATE banco_programa_lotes') && e.valores.includes('fallido'))
    expect(Number(cierre?.valores[1])).toBeGreaterThan(0)
  })

  it('409 «sin_margen» si lo gastado en 24 h más el tope del lote pasa el tope diario: ni lote ni IA', async () => {
    gastadoEn24h = 14.6 // + 0,5 de tope > 15 (el de fábrica)
    const res = await post({ unidad: 1, estimadoVisto: 1000 })
    expect(res.status).toBe(409)
    expect((await res.json()).codigo).toBe('sin_margen')
    expect(abrioLote()).toBe(false)
    expect(iaLlamada()).toBe(false)
  })

  it('justo en el tope diario entra; con AI_DAILY_BUDGET_USD más chico, no', async () => {
    gastadoEn24h = 14.5
    expect((await post({ unidad: 1, estimadoVisto: 1000 })).status).toBe(200)
    vi.stubEnv('AI_DAILY_BUDGET_USD', '0.01')
    gastadoEn24h = 0
    expect((await post({ unidad: 1, estimadoVisto: 1000 })).status).toBe(409)
  })
})

describe('PATCH /api/admin/programas/[clave]/banco: retirar una pregunta (COM2g)', () => {
  const patch = (cuerpo: unknown) => PATCH(pedido(cuerpo, 'PATCH'), params())

  it('403 si no sos admin', async () => {
    viewer.actual = { id: 'u1', email: 'alumna@ejemplo.test', isGuest: false }
    expect((await patch({ preguntaId: 3 })).status).toBe(403)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('400 sin un preguntaId entero', async () => {
    expect((await patch({})).status).toBe(400)
    expect((await patch({ preguntaId: 'x' })).status).toBe(400)
    expect((await patch({ preguntaId: 0 })).status).toBe(400)
    expect((await patch({ preguntaId: 2147483648 })).status).toBe(400)
  })

  it('retira la pregunta solo si es de este programa', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = partes.join('?')
      escrituras.push({ sql: q, valores })
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      if (q.includes('UPDATE banco_programa_preguntas')) return [{ id: 3 }]
      return []
    })
    const res = await patch({ preguntaId: 3, motivo: 'clave' })
    expect(res.status).toBe(200)
    const update = escrituras.find((e) => e.sql.includes('UPDATE banco_programa_preguntas'))
    expect(update?.valores).toContain(3)
    expect(update?.valores).toContain(7) // el id del programa
    expect(update?.sql).toMatch(/programa_id/)
  })

  it('404 si la pregunta no existe, ya estaba retirada o es de otro programa', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('to_regclass') ? [{ preguntas: 'a', servidas: 'b', lotes: 'c' }] : []))
    expect((await patch({ preguntaId: 99, motivo: 'clave' })).status).toBe(404)
  })
})

describe('PATCH: el motivo del retiro de a una (L39-b · C527)', () => {
  const patch = (cuerpo: unknown) => PATCH(pedido(cuerpo, 'PATCH'), params())
  const updates = () => escrituras.filter((e) => e.sql.includes('UPDATE banco_programa_preguntas'))
  const conFila = () =>
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = partes.join('?')
      escrituras.push({ sql: q, valores })
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      return q.includes('UPDATE banco_programa_preguntas') ? [{ id: 3 }] : []
    })

  it('guarda el mismo texto que el retiro en tanda', async () => {
    conFila()
    expect((await patch({ preguntaId: 3, motivo: 'repetida' })).status).toBe(200)
    expect(updates()[0].valores).toContain('Retirada por el admin: Está repetida')
    expect((await patch({ preguntaId: 3, motivo: 'otro', detalle: '  notación vieja ' })).status).toBe(200)
    expect(updates()[1].valores).toContain('Retirada por el admin: notación vieja')
  })

  it.each([
    {},
    { motivo: 'porque sí' },
    { motivo: 'toString' },
    { motivo: 'otro' },
    { motivo: 'otro', detalle: '   ' },
    { motivo: 'otro', detalle: 'x'.repeat(201) },
  ])('400 y no toca nada con %j', async (extra) => {
    conFila()
    const res = await patch({ preguntaId: 3, ...extra })
    expect(res.status).toBe(400)
    expect(updates()).toEqual([])
  })
})

describe('PATCH reactivar (COM9d)', () => {
  const reactivar = (cuerpo: unknown) => PATCH(pedido(cuerpo, 'PATCH'), params())

  it('403 si no sos admin, sin tocar la base', async () => {
    viewer.actual = { id: 'u1', email: 'alumna@ejemplo.test', isGuest: false }
    expect((await reactivar({ preguntaId: 3, accion: 'reactivar' })).status).toBe(403)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('reactiva solo una retirada de este programa', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = partes.join('?')
      escrituras.push({ sql: q, valores })
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      if (q.includes('UPDATE banco_programa_preguntas')) return [{ id: 3 }]
      return []
    })
    const res = await reactivar({ preguntaId: 3, accion: 'reactivar' })
    expect(res.status).toBe(200)
    const update = escrituras.find((e) => e.sql.includes('UPDATE banco_programa_preguntas'))
    expect(update?.sql).toMatch(/SET estado = 'activa'/)
    expect(update?.valores).toEqual(expect.arrayContaining([3, 7]))
  })

  it('404 si no estaba retirada o es de otro programa', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('to_regclass') ? [{ preguntas: 'a', servidas: 'b', lotes: 'c' }] : []))
    expect((await reactivar({ preguntaId: 99, accion: 'reactivar' })).status).toBe(404)
  })

  it('400 con una acción desconocida o sin id', async () => {
    const mala = await reactivar({ preguntaId: 3, accion: 'borrar' })
    expect(mala.status).toBe(400)
    expect(((await mala.json()) as { error: string }).error).toBe(T.errores.pedidoInvalido)
    expect((await reactivar({ accion: 'reactivar' })).status).toBe(400)
  })
})

describe('PATCH: retirar varias con motivo (L12.2)', () => {
  const patch = (cuerpo: unknown) => PATCH(pedido(cuerpo, 'PATCH'), params())
  /** La base simulada: cambia solo las activas del programa 7 que se le piden. */
  const conBase = (activas: Set<number>) =>
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = partes.join('?')
      escrituras.push({ sql: q, valores })
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      if (q.includes('UPDATE banco_programa_preguntas')) {
        const [, ids, programa] = valores as [string, number[], number]
        const tocadas = programa === 7 ? ids.filter((id) => activas.has(id)) : []
        tocadas.forEach((id) => activas.delete(id))
        return tocadas.map((id) => ({ id }))
      }
      return []
    })
  const updates = () => escrituras.filter((e) => e.sql.includes('UPDATE banco_programa_preguntas'))

  it('403 si no sos admin (también invitada o sin sesión), sin tocar la base', async () => {
    for (const v of [null, { id: 'u1', email: 'alumna@ejemplo.test', isGuest: false }, { id: 'g', email: 'admin@ejemplo.test', isGuest: true }]) {
      viewer.actual = v
      expect((await patch({ preguntaIds: [1], motivo: 'clave' })).status).toBe(403)
    }
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('404 con el banco apagado', async () => {
    vi.stubEnv('MAESTRIA_BANCO_DEL_PROGRAMA', '')
    expect((await patch({ preguntaIds: [1], motivo: 'clave' })).status).toBe(404)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('retira en una sola sentencia, sin repetir ids, con el motivo, y dice cuántas cambió; repetirlo cambia 0', async () => {
    conBase(new Set([1, 2]))
    const res = await patch({ preguntaIds: [1, 2, 2, 99], motivo: 'repetida' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, cambiadas: 2 })
    expect(updates()).toHaveLength(1)
    expect(updates()[0].valores).toEqual([`Retirada por el admin: ${T.varias.motivos.repetida}`, [1, 2, 99], 7])
    expect(await (await patch({ preguntaIds: [1, 2], motivo: 'repetida' })).json()).toEqual({ ok: true, cambiadas: 0 })
  })

  it('ids de otro programa no se tocan: la sentencia va atada al programa de la URL', async () => {
    const activas = new Set([1])
    conBase(activas)
    obtenerPrograma.mockResolvedValueOnce({ ...PROGRAMA, id: 8 })
    expect(await (await patch({ preguntaIds: [1], motivo: 'tema' })).json()).toEqual({ ok: true, cambiadas: 0 })
    expect(updates()[0].sql).toMatch(/programa_id = /)
    expect(activas.has(1)).toBe(true)
  })

  it('«otro» guarda el texto escrito', async () => {
    conBase(new Set([1]))
    await patch({ preguntaIds: [1], motivo: 'otro', detalle: '  usa una notación vieja  ' })
    expect(updates()[0].valores[0]).toBe('Retirada por el admin: usa una notación vieja')
  })

  it('400 sin motivo válido, sin texto en «otro», con ids raros, vacíos, demasiados o mezclado con otra acción', async () => {
    const malos = [
      { preguntaIds: [1] },
      { preguntaIds: [1], motivo: 'porque sí' },
      { preguntaIds: [1], motivo: 'toString' },
      { preguntaIds: [1], motivo: 'otro' },
      { preguntaIds: [1], motivo: 'otro', detalle: '   ' },
      { preguntaIds: [1], motivo: 'otro', detalle: 'x'.repeat(201) },
      { preguntaIds: [], motivo: 'clave' },
      { preguntaIds: 3, motivo: 'clave' },
      { preguntaIds: [1, '2'], motivo: 'clave' },
      { preguntaIds: [0], motivo: 'clave' },
      { preguntaIds: Array.from({ length: 201 }, (_, i) => i + 1), motivo: 'clave' },
      { preguntaIds: [1], motivo: 'clave', preguntaId: 1 },
      { preguntaIds: [1], motivo: 'clave', accion: 'reactivar' },
    ]
    for (const cuerpo of malos) expect((await patch(cuerpo)).status, JSON.stringify(cuerpo).slice(0, 80)).toBe(400)
    expect(updates()).toHaveLength(0)
  })

  it('200 ids es el máximo que entra', async () => {
    conBase(new Set([1]))
    expect((await patch({ preguntaIds: Array.from({ length: 200 }, (_, i) => i + 1), motivo: 'clave' })).status).toBe(200)
  })

  it('500 si la base falla (no dice que retiró 0)', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      if (partes.join('?').includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      throw new Error('se cayó')
    })
    expect((await patch({ preguntaIds: [1], motivo: 'clave' })).status).toBe(500)
  })
})

/**
 * L63 (ux81-2) · Repetir un tema no gasta IA si hay banco: la práctica se arma con lo que no vio más lo que erró, aunque queden
 * menos que las pedidas. Todo simulado: ningún test llama a un modelo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  generateObject: vi.fn(),
  generateText: vi.fn(),
  guardAiCall: vi.fn(),
  guardFinish: vi.fn(),
  guardFail: vi.fn(),
  sqlMock: vi.fn(),
  getViewer: vi.fn(),
  bloqueoParaGenerar: vi.fn(),
  perfilSinRomper: vi.fn(),
  accesoParaGenerar: vi.fn(),
  registrarUso: vi.fn(),
  viewerParaMateriaDe: vi.fn(),
  grupoDeLaMateriaDelPortal: vi.fn(),
  generateQuiz: vi.fn(),
  firmarCobro: vi.fn(),
  captureRouteFailure: vi.fn(),
  tieneLa080: vi.fn(),
  materiaParaElBanco: vi.fn(),
  preguntasDelTema: vi.fn(),
  servidasDe: vi.fn(),
  marcarServidas: vi.fn(),
  sumarAlBanco: vi.fn(),
}))

vi.mock('ai', () => ({ generateObject: h.generateObject, generateText: h.generateText }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => (model: string) => ({ modelId: model }) }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: h.guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: h.captureRouteFailure }))
vi.mock('@/lib/db', () => ({ sql: h.sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer: h.getViewer }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: h.bloqueoParaGenerar }))
vi.mock('@/lib/fichas-server', () => ({ perfilSinRomper: h.perfilSinRomper }))
vi.mock('@/lib/autodidacta-server', () => ({ accesoParaGenerar: h.accesoParaGenerar, registrarUso: h.registrarUso, simulacrosDeHoy: vi.fn(async () => 0) }))
vi.mock('@/lib/portal-materia-server', () => ({ viewerParaMateriaDe: h.viewerParaMateriaDe, grupoDeLaMateriaDelPortal: h.grupoDeLaMateriaDelPortal }))
vi.mock('@/lib/cobro-del-diagnostico-server', () => ({ firmarCobro: h.firmarCobro }))
vi.mock('@/lib/programas-compartidos-banco-server', () => ({
  tieneLa080: h.tieneLa080,
  materiaParaElBanco: h.materiaParaElBanco,
  preguntasDelTema: h.preguntasDelTema,
  // L69-7: la práctica pide todos los temas juntos; el doble sigue siendo por tema.
  stockDeLosTemas: async (p: number, claves: string[]) => (await Promise.all(claves.map((c) => h.preguntasDelTema(p, c)))).flat(),
  servidasDe: h.servidasDe,
  marcarServidas: h.marcarServidas,
  sumarAlBanco: h.sumarAlBanco,
}))
vi.mock('@/lib/quiz-generation', async (original) => {
  const real = await original<typeof import('@/lib/quiz-generation')>()
  return { ...real, generateQuiz: h.generateQuiz }
})

import { crearLectorDeEventos, TIPO_NDJSON, type EventoDeGeneracion } from '@/lib/stream-generacion'
import { POST } from './route'

const TEMA_A = 'Medidas de tendencia central'
const TEMA_B = 'Medidas de dispersión'
const TEMARIO = [{ id: 'u-1', name: 'Estadística descriptiva', topics: [{ id: 'u-1-t-1', name: TEMA_A }, { id: 'u-1-t-2', name: TEMA_B }] }]
const COPIA = [{ id: 'ad-u-1', name: 'Estadística descriptiva', topics: [{ id: 'ad-u-1-t-1', name: TEMA_A }, { id: 'ad-u-1-t-2', name: TEMA_B }] }]

const ENUNCIADOS = [
  'Qué valor deja a la mitad de los datos por debajo cuando están ordenados',
  'Cómo se llama el dato que más veces aparece en una muestra',
  'Qué ocurre con el promedio si se suma una constante a cada dato',
  'Para qué sirve ordenar los datos antes de buscar el valor central',
  'Qué medida se afecta más con un dato extremo muy alejado',
  'Cuándo una muestra puede tener dos modas distintas',
  'Qué indica un rango igual a cero en un conjunto de datos',
  'Cómo se obtiene la desviación de un dato respecto de su media',
  'Por qué la varianza se expresa en unidades al cuadrado',
  'Qué ventaja tiene el desvío estándar sobre la varianza al interpretar',
  'Qué pasa con la dispersión si todos los datos se multiplican por tres',
  'Cuál medida de dispersión usa solo los dos valores extremos',
  'Qué significa que dos grupos tengan igual media y distinto desvío',
  'Cómo se calcula el rango intercuartil a partir de los cuartiles',
  'Cuándo conviene comparar dispersiones con el coeficiente de variación',
  'Qué representa el primer cuartil dentro de una distribución ordenada',
]

function delStock(id: number, tema: string, enunciado: string) {
  return {
    id,
    temaClave: tema === TEMA_A ? 'medidas de tendencia central' : 'medidas de dispersion',
    temaNombre: tema,
    tipo: 'multiple_choice',
    pregunta: { type: 'multiple_choice', question: `${enunciado}?`, options: ['Opción uno', 'Opción dos', 'Opción tres', 'Opción cuatro'], correctAnswer: 1, explanation: 'Porque así se define.' },
    huella: `h${id}`,
    firmaNumerica: null,
    verificacion: 'ok',
  }
}

/** `porTema` preguntas de cada tema, con ids correlativos y enunciados distintos. */
function stockDe(porTema: number) {
  return [
    ...ENUNCIADOS.slice(0, porTema).map((e, i) => delStock(i + 1, TEMA_A, e)),
    ...ENUNCIADOS.slice(8, 8 + porTema).map((e, i) => delStock(100 + i + 1, TEMA_B, e)),
  ]
}

function request(body: Record<string, unknown> = {}, accept: string | null = TIPO_NDJSON) {
  return new Request('http://localhost/api/generate-quiz', {
    method: 'POST',
    headers: accept ? { accept } : {},
    body: JSON.stringify({
      subject: 'Probabilidad y Estadística',
      topics: [{ id: 'ad-u-1-t-1', name: TEMA_A }, { id: 'ad-u-1-t-2', name: TEMA_B }],
      mode: 'practico',
      questionCount: 10,
      nivel: 'Superior',
      questionTypes: ['multiple_choice'],
      teacherProgramId: 57,
      ...body,
    }),
  })
}

async function leer(response: Response): Promise<EventoDeGeneracion[]> {
  const lector = crearLectorDeEventos()
  const texto = await response.text()
  return [...lector.empujar(texto), ...lector.cerrar()]
}

const ALUMNA = { id: 'u1', role: 'ALUMNO', isGuest: false, displayName: 'A', email: 'a@b.c' }
const SIN_PASE = { personal: true, ajena: false, acceso: { pase: null, quedan: { diagnostico: 1, practica: 2, simulacro: 0 } } }
const BANCO_ANTES = process.env.MAESTRIA_BANCO_DEL_PROGRAMA
const VERIFICADOR_ANTES = process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA

beforeEach(() => {
  vi.clearAllMocks()
  process.env.MAESTRIA_BANCO_DEL_PROGRAMA = '1'
  process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA = 'ninguno'
  for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {})
  h.getViewer.mockResolvedValue(ALUMNA)
  h.bloqueoParaGenerar.mockResolvedValue(null)
  h.accesoParaGenerar.mockResolvedValue(SIN_PASE)
  h.viewerParaMateriaDe.mockResolvedValue(null)
  h.registrarUso.mockResolvedValue(undefined)
  h.firmarCobro.mockResolvedValue({ emitidoEn: 1700000000000, firma: 'firma-de-prueba' })
  h.sqlMock.mockResolvedValue([])
  h.guardAiCall.mockResolvedValue({ ok: true, viewer: ALUMNA, actor: 'alumno', finish: h.guardFinish, fail: h.guardFail })
  h.tieneLa080.mockResolvedValue(true)
  h.materiaParaElBanco.mockResolvedValue({ programaId: 9, programaConInstituto: true, temario: TEMARIO, unidades: COPIA, area: null, subject: 'Probabilidad y Estadística' })
  h.preguntasDelTema.mockImplementation(async (_p: number, clave: string) => stockDe(8).filter((s) => s.temaClave === clave))
  h.servidasDe.mockResolvedValue([])
  h.marcarServidas.mockResolvedValue(10)
  h.sumarAlBanco.mockResolvedValue({ nuevas: 0, repetidas: 0, parecidas: 0, noAptas: {} })
  h.generateQuiz.mockResolvedValue({ ok: true, questions: [] })
})

afterEach(() => {
  vi.restoreAllMocks()
  if (BANCO_ANTES === undefined) delete process.env.MAESTRIA_BANCO_DEL_PROGRAMA
  else process.env.MAESTRIA_BANCO_DEL_PROGRAMA = BANCO_ANTES
  if (VERIFICADOR_ANTES === undefined) delete process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA
  else process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA = VERIFICADOR_ANTES
})


/** Un solo tema con `n` en el banco; `vistas` ya le salieron y de esas `erradas` las contestó mal la última vez. */
function unTema(n: number, vistas: number, erradas: { n: number; bien?: boolean }[] = []) {
  h.preguntasDelTema.mockImplementation(async (_p: number, clave: string) => stockDe(n).filter((s) => s.temaClave === clave))
  h.servidasDe.mockResolvedValue(Array.from({ length: vistas }, (_, i) => i + 1))
  h.sqlMock.mockImplementation(async (partes: TemplateStringsArray) =>
    partes.join('').includes('materia_personal_id') ? erradas.map((e) => ({ question_text: `${ENUNCIADOS[e.n - 1]}?`, is_correct: e.bien === true })) : [],
  )
}

const pedir = (extra: Record<string, unknown> = {}) =>
  POST(request({ autodidactaTipo: 'practica', topics: [{ id: 'ad-u-1-t-1', name: TEMA_A }], ...extra }, null))
const enunciadosDe = async (r: Response) => ((await r.json()) as { questions: { question: string }[] }).questions.map((q) => q.question)
const texto = (n: number) => `${ENUNCIADOS[n - 1]}?`

describe('L63 · el banco agotado en parte', () => {
  it('sirve las que no vio aunque sean menos que las pedidas: ni la IA ni el guard, y un solo uso', async () => {
    unTema(8, 2)
    const salieron = await enunciadosDe(await pedir())
    expect(salieron.sort()).toEqual([3, 4, 5, 6, 7, 8].map(texto).sort())
    expect(h.generateQuiz).not.toHaveBeenCalled()
    expect(h.guardAiCall).not.toHaveBeenCalled()
    expect(h.registrarUso).toHaveBeenCalledTimes(1)
  })

  it('suma las que erró, sin las que después contestó bien y sin repetir', async () => {
    unTema(8, 5, [{ n: 1 }, { n: 2 }, { n: 4, bien: true }, { n: 4 }])
    const salieron = await enunciadosDe(await pedir())
    expect(salieron.sort()).toEqual([1, 2, 6, 7, 8].map(texto).sort())
    expect(h.generateQuiz).not.toHaveBeenCalled()
    const consulta = (h.sqlMock.mock.calls as [TemplateStringsArray, ...unknown[]][]).find(([p]) => p.join('').includes('materia_personal_id'))!
    expect(consulta.slice(1, 3)).toEqual(['u1', 57])
  })

  it('las erradas entran solo para completar: con 10 sin ver no vuelve ninguna', async () => {
    unTema(14, 4, [{ n: 1 }])
    const salieron = await enunciadosDe(await pedir())
    expect(salieron.sort()).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(texto).sort())
    expect(h.generateQuiz).not.toHaveBeenCalled()
  })

  it('con el stream, el total es el de lo que se sirve', async () => {
    unTema(8, 2)
    const eventos = await leer(await POST(request({ autodidactaTipo: 'practica', topics: [{ id: 'ad-u-1-t-1', name: TEMA_A }] })))
    expect(eventos[0]).toEqual({ tipo: 'inicio', total: 6 })
    expect(eventos.at(-1)).toEqual({ tipo: 'fin', recibidas: 6, faltan: 0 })
  })

  it('con menos del mínimo (5) se genera como hoy', async () => {
    unTema(8, 4)
    await pedir()
    expect(h.generateQuiz).toHaveBeenCalledTimes(1)
  })

  it('con el banco vacío se genera como hoy', async () => {
    unTema(0, 0)
    await pedir()
    expect(h.generateQuiz).toHaveBeenCalledTimes(1)
  })

  it('con uno de los temas pedidos sin banco se genera como hoy', async () => {
    h.preguntasDelTema.mockImplementation(async (_p: number, clave: string) => stockDe(8).filter((s) => s.temaClave === clave && clave === 'medidas de tendencia central'))
    await POST(request({ autodidactaTipo: 'practica' }, null))
    expect(h.generateQuiz).toHaveBeenCalledTimes(1)
  })

  it('el diagnóstico sigue como estaba', async () => {
    unTema(8, 2)
    await pedir({ autodidactaTipo: 'diagnostico' })
    expect(h.generateQuiz).toHaveBeenCalledTimes(1)
  })

  it('si no se pueden leer sus respuestas, sirve igual lo que no vio', async () => {
    unTema(8, 2)
    h.sqlMock.mockRejectedValue(Object.assign(new Error('no existe la columna'), { code: '42703' }))
    expect(await enunciadosDe(await pedir())).toHaveLength(6)
    expect(h.generateQuiz).not.toHaveBeenCalled()
  })
})

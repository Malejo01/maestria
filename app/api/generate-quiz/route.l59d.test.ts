/** L59 (K3) · Sin pase no hay respuesta corta: lo decide el servidor, en el pedido a la IA y en el banco. */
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
vi.mock('@/lib/autodidacta-server', () => ({ accesoParaGenerar: h.accesoParaGenerar, registrarUso: h.registrarUso }))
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

import { TIPO_NDJSON } from '@/lib/stream-generacion'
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

const pedidoALaIa = () => h.generateQuiz.mock.calls[0][0] as { soloTipos?: string[] }
const SIN_CORTA = ['multiple_choice', 'true_false', 'numeric']

describe('K3 · el pedido a la IA', () => {
  beforeEach(() => h.tieneLa080.mockResolvedValue(false))
  it.each(['practica', 'diagnostico', 'simulacro'])('sin pase (%s), solo opción múltiple, verdadero/falso y numéricas', async (tipo) => {
    await POST(request({ autodidactaTipo: tipo, questionTypes: ['short_answer', 'multiple_choice'], soloTipos: ['short_answer'] }, null))
    if (tipo === 'simulacro') return expect(h.generateQuiz).not.toHaveBeenCalled()
    expect(pedidoALaIa().soloTipos).toEqual(SIN_CORTA)
  })
  it('con pase, todos los tipos', async () => {
    h.accesoParaGenerar.mockResolvedValue({ personal: true, ajena: false, acceso: { pase: '2027-01-30', quedan: { diagnostico: null, practica: null, simulacro: null } } })
    await POST(request({ autodidactaTipo: 'practica', soloTipos: ['multiple_choice'] }, null))
    expect(pedidoALaIa().soloTipos).toBeUndefined()
  })
})

describe('K3 · el banco', () => {
  it('sin pase no sirve una respuesta corta, ni aunque se la pidan', async () => {
    const cortas = stockDe(8).map((s) => ({ ...s, id: s.id + 500, huella: `c${s.id}`, tipo: 'short_answer', pregunta: { ...s.pregunta, type: 'short_answer', question: `Nombrá: ${s.pregunta.question}`, correctAnswer: 'x', acceptedAnswers: ['x'] } }))
    h.preguntasDelTema.mockImplementation(async (_p: number, clave: string) => [...cortas, ...stockDe(8)].filter((s) => s.temaClave === clave))
    const r = (await (await POST(request({ autodidactaTipo: 'practica', questionTypes: ['short_answer'] }, null))).json()) as { questions: { type: string }[] }
    expect(h.generateQuiz).not.toHaveBeenCalled()
    expect(r.questions).toHaveLength(10)
    expect(r.questions.every((q) => q.type === 'multiple_choice')).toBe(true)
  })
})

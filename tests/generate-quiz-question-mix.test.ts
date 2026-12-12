import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generateObject } from 'ai'
import { sql } from '@/lib/db'
import { POST } from '@/app/api/generate-quiz/route'

/**
 * La precedencia entre lo que sugiere el programa de cátedra
 * (`curriculum.tipos_pregunta_sugeridos`, migración 023) y lo que el usuario
 * pidió explícitamente.
 *
 * La columna se llama "sugeridos" y el comportamiento tiene que coincidir: es un
 * default pre-seleccionado, no una restricción. El alumno destilda tipos en el
 * selector y el docente arma el cuestionario con los que quiere; en los dos
 * casos manda la persona. Lo único que la sugerencia corrige es el llamador que
 * no eligió nada, que hasta ahora caía a 100% opción múltiple.
 *
 * Se prueba mirando el system prompt que recibe el modelo porque es el único
 * lugar donde la decisión se vuelve observable: no hay valor de retorno que
 * diga "usé estos tipos".
 */

vi.mock('ai', () => ({
  generateObject: vi.fn(),
  generateText: vi.fn(),
}))

vi.mock('@ai-sdk/google', () => ({
  createGoogleGenerativeAI: () => () => 'modelo-de-prueba',
}))

vi.mock('@/lib/db', () => ({ sql: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getViewer: async () => null }))

vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: async () => null }))

vi.mock('@/lib/ai-guard', () => ({
  guardAiCall: vi.fn(async () => ({
    ok: true as const,
    finish: vi.fn(async () => {}),
    fail: vi.fn(async () => {}),
  })),
}))

vi.mock('@/lib/observability', () => ({
  captureAiSchemaFailure: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

const QUESTION_COUNT = 20

/** Mezcla de la Unidad 7 del programa: sesgada a producir la respuesta. */
const MEZCLA_DERIVADAS = {
  numeric: 50,
  short_answer: 25,
  multiple_choice: 20,
  true_false: 5,
}

/** Preguntas distintas entre sí, para que ninguna caiga por el dedup. */
const fakeQuestions = () =>
  Array.from({ length: QUESTION_COUNT }, (_, i) => ({
    id: `q${i + 1}`,
    topic: 'derivadas',
    topicName: 'Derivadas',
    type: 'numeric' as const,
    question: `Derivada número ${i + 1} de la serie de prueba`,
    explanation: 'Explicación de prueba.',
    correctAnswer: i + 1,
  }))

function buildRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/generate-quiz', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subject: 'Matemática',
      subjectUnits: [{ id: 'u7', name: 'Unidad 7 — Derivadas', topics: [] }],
      topics: [{ id: 'derivada', name: 'Derivada: definición y aplicaciones.' }],
      mode: 'practico',
      questionCount: QUESTION_COUNT,
      nivel: 'Superior',
      grado: '1er Año',
      carrera: 'Tecnicatura Superior en Análisis de Sistemas',
      ...body,
    }),
  })
}

/**
 * LS409c · Con más de 12 preguntas el pedido se reparte en llamadas (20 = 10 + 10). La distribución que importa es la del TOTAL:
 * se suman las de todas las partes de la primera ronda (una llamada por parte, sin contar reintentos ni mitades).
 */
const partesDeLaPrimeraRonda = () => {
  const vistas = new Map<string, { system: string; prompt: string }>()
  for (const [args] of vi.mocked(generateObject).mock.calls) {
    const a = args as { system: string; prompt: string }
    const parte = /parte (\d+) de (\d+)/.exec(a.prompt)
    const clave = parte ? parte[1] : 'unica'
    if (!vistas.has(clave)) vistas.set(clave, { system: a.system, prompt: a.prompt })
  }
  return [...vistas.values()]
}
const distribucionDelTotal = () => {
  const total: Record<string, number> = {}
  for (const { system } of partesDeLaPrimeraRonda()) {
    for (const m of system.matchAll(/^- (\w+): (\d+) pregunta/gm)) total[m[1]] = (total[m[1]] ?? 0) + Number(m[2])
  }
  return total
}
/** El system prompt de todas las partes, para los `toContain` de tipos y de reglas. */
const systemPrompt = () => partesDeLaPrimeraRonda().map((p) => p.system).join('\n=====\n')

describe('/api/generate-quiz · mezcla sugerida vs. elección del usuario', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(sql).mockResolvedValue([
      {
        eje: 'Unidad 7 — Derivadas',
        contexto_profesional: null,
        tipos_pregunta_sugeridos: MEZCLA_DERIVADAS,
      },
    ] as never)
    vi.mocked(generateObject).mockResolvedValue({
      object: { questions: fakeQuestions() },
      usage: {},
    } as never)
  })

  it('aplica la mezcla del programa cuando el llamador no eligió tipos', async () => {
    // El agujero que esto tapa: sin `questionTypes` en el body, la ruta caía a
    // ['multiple_choice'] y el cuestionario salía 100% de reconocimiento aunque
    // el programa pidiera lo contrario. Le pasa a los cuestionarios de aula.
    await POST(buildRequest({}))
    const prompt = systemPrompt()

    expect(prompt).toContain('DISTRIBUCIÓN OBLIGATORIA POR TIPO')
    expect(distribucionDelTotal()).toEqual({ numeric: 10, short_answer: 5, multiple_choice: 4, true_false: 1 })
  })

  it('una selección explícita del usuario gana sobre lo sugerido', async () => {
    // El docente quiere un cuestionario de opción múltiple y verdadero/falso.
    // La sugerencia de la cátedra pesa 75% en producción y tiene que ceder por
    // completo: ni una numérica, ni una de respuesta corta.
    await POST(buildRequest({ questionTypes: ['multiple_choice', 'true_false'] }))
    const prompt = systemPrompt()

    // Ronda T: con más de un tipo, ninguno pasa de la mitad (la cátedra
    // ponderaba 16 y 4; el tope los deja en 10 y 10).
    expect(distribucionDelTotal()).toEqual({ multiple_choice: 10, true_false: 10 })
    expect(prompt).toContain('No generes ninguna pregunta de tipo: numeric, short_answer')

    // Y los campos del tipo excluido tampoco se le describen al modelo.
    expect(prompt).not.toContain('TIPO "numeric"')
    expect(prompt).toContain('TIPO "multiple_choice"')
  })

  it('respeta una selección de un solo tipo, aunque el programa lo pondere poco', async () => {
    // true_false pesa 5 sobre 100 en el programa. Elegido solo, es el 100% del
    // cuestionario: la sugerencia no puede colar otros tipos "para compensar".
    await POST(buildRequest({ questionTypes: ['true_false'] }))
    const prompt = systemPrompt()

    expect(prompt).toContain('TIPO "true_false"')
    expect(prompt).not.toContain('TIPO "numeric"')
    expect(prompt).not.toContain('TIPO "multiple_choice"')
  })

  it('incluye un tipo que el usuario pidió y el programa no pondera', async () => {
    vi.mocked(sql).mockResolvedValue([
      {
        eje: 'Unidad 7 — Derivadas',
        contexto_profesional: null,
        tipos_pregunta_sugeridos: { numeric: 50, short_answer: 25 },
      },
    ] as never)

    await POST(buildRequest({ questionTypes: ['numeric', 'short_answer', 'true_false'] }))
    const prompt = systemPrompt()

    expect(prompt).toContain('TIPO "true_false"')
    expect(prompt).toMatch(/- true_false: [1-9]\d* pregunta/)
  })

  it('Ronda T · A4: sin mezcla declarada, la mezcla del área (antes era "parejo")', async () => {
    // Todo K-12 y cualquier programa Superior que no declare la columna: el
    // reparto sale del perfil del área (lib/areas.ts), recortado a lo elegido.
    vi.mocked(sql).mockResolvedValue([] as never)

    await POST(buildRequest({ questionTypes: ['multiple_choice', 'short_answer'] }))
    const prompt = systemPrompt()

    expect(prompt).toContain('DISTRIBUCIÓN OBLIGATORIA POR TIPO')
    expect(prompt).not.toContain('Distribuí las preguntas de forma pareja entre los tipos solicitados.')
    expect(distribucionDelTotal()).toEqual({ multiple_choice: 10, short_answer: 10 })
  })

  it('Ronda T · A4: sin tipos elegidos ni mezcla declarada, los tipos de la mezcla del área', async () => {
    vi.mocked(sql).mockResolvedValue([] as never)

    await POST(buildRequest({}))
    const prompt = systemPrompt()

    // Matemática práctico: produce (numérica y respuesta corta) y nada pasa del 50 %.
    expect(prompt).toContain('TIPO "multiple_choice"')
    expect(prompt).toContain('TIPO "numeric"')
    expect(distribucionDelTotal().numeric).toBe(9)
    expect(Object.values(distribucionDelTotal()).reduce((a, b) => a + b, 0)).toBe(QUESTION_COUNT)
  })

  it('LS409c · ninguna parte recibe un tipo en cero como obligatorio, y cada una suma su tamaño', async () => {
    await POST(buildRequest({}))
    for (const { system } of partesDeLaPrimeraRonda()) {
      expect(system).not.toMatch(/^- \w+: 0 pregunta/m)
      const suma = [...system.matchAll(/^- \w+: (\d+) pregunta/gm)].reduce((a, m) => a + Number(m[1]), 0)
      expect(suma).toBe(10)
    }
  })

  it('LS409c · 27 preguntas con una mezcla impar: el total por tipo es el de una sola llamada', async () => {
    vi.mocked(sql).mockResolvedValue([
      { eje: 'Unidad 7 — Derivadas', contexto_profesional: null, tipos_pregunta_sugeridos: { numeric: 41, short_answer: 27, multiple_choice: 19, true_false: 13 } },
    ] as never)
    await POST(buildRequest({ questionCount: 27 }))
    const { distributeQuestionCounts } = await import('@/lib/question-mix')
    const esperado = Object.fromEntries(distributeQuestionCounts({ numeric: 41, short_answer: 27, multiple_choice: 19, true_false: 13 }, 27).map((c) => [c.type, c.count]))
    const dist = distribucionDelTotal()
    // Con el tope «ninguno pasa de la mitad» el total puede variar un poco respecto de los pesos crudos: lo que no puede es perder o sobrar preguntas.
    expect(Object.values(dist).reduce((a, b) => a + b, 0)).toBe(27)
    expect(partesDeLaPrimeraRonda()).toHaveLength(3)
    for (const tipo of Object.keys(esperado)) expect(Math.abs((dist[tipo] ?? 0) - esperado[tipo])).toBeLessThanOrEqual(2)
  })
})

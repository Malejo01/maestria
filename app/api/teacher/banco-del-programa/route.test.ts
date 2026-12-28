import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** L11-1 · POST /api/teacher/banco-del-programa: solo lee, y sin alguna condición no hay banco. */
const h = vi.hoisted(() => ({ sql: vi.fn(), getTeacherViewer: vi.fn(), guardAiCall: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('ai', () => ({ generateObject: vi.fn(), generateText: vi.fn() }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => () => 'modelo-simulado' }))
vi.mock('@/lib/db', () => ({ sql: h.sql }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: h.getTeacherViewer }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: h.guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: h.captureRouteFailure, captureAiSchemaFailure: vi.fn() }))

import { enunciadosDeSusTareas } from '@/lib/programas-compartidos-banco-armar-server'
import { olvidarLa080 } from '@/lib/programas-compartidos-banco-server'
import { POST } from './route'

const TEMA = 'Medidas de dispersión'
const UNIDADES = [{ id: 'u-1', name: 'Estadística', topics: [{ id: 'u-1-t-1', name: TEMA }] }]
const ENUNCIADOS = [
  'Cómo se calcula el rango intercuartil a partir de los cuartiles',
  'Por qué la varianza se expresa en unidades al cuadrado',
  'Qué indica un rango igual a cero en un conjunto de datos',
  'Cuándo conviene usar el coeficiente de variación para comparar',
]
const STOCK = ENUNCIADOS.map((e, i) => ({
  id: i + 1, tema_clave: 'medidas de dispersion', tipo: 'multiple_choice', firma_numerica: null,
  pregunta: { type: 'multiple_choice', question: `${e}?`, options: ['uno', 'dos', 'tres', 'cuatro'], correctAnswer: 1, explanation: 'Porque sí.' },
}))

let consultas: { texto: string; valores: unknown[] }[] = []
let materia: unknown[] = []
let tareas: unknown[] = []
let falla: string | null = null

const PEDIDO = { materiaId: 57, temas: [{ id: 'u-1-t-1', name: 'nombre del cliente que no se usa' }], tipos: ['multiple_choice'], cantidad: 10, previas: [] as { question: string }[] }
const pedir = (cuerpo: unknown = PEDIDO) =>
  POST(new Request('http://x/api/teacher/banco-del-programa', { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }))

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa080()
  vi.stubEnv('MAESTRIA_BANCO_DEL_PROGRAMA', '1')
  vi.stubEnv('MAESTRIA_BANCO_EN_ARMAR', '1')
  consultas = []
  materia = [{ programa_id: 9, units: UNIDADES, pedagogy_profile: {} }]
  tareas = []
  falla = null
  h.getTeacherViewer.mockResolvedValue({ id: 'docente-1' })
  h.sql.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join(' ? ')
    consultas.push({ texto, valores })
    if (falla && texto.includes(falla)) throw new Error('la base no responde')
    if (texto.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
    if (texto.includes('FROM teacher_programs')) return materia
    if (texto.includes('FROM teacher_quizzes')) return tareas
    if (texto.includes('FROM banco_programa_preguntas')) return STOCK
    return []
  })
})

afterEach(() => {
  vi.unstubAllEnvs()
  // Solo lee: ni escribe en ninguna tabla ni toca el guard de IA.
  for (const c of consultas) expect(c.texto).not.toMatch(/\b(INSERT|UPDATE|DELETE)\b/i)
  expect(h.guardAiCall).not.toHaveBeenCalled()
})

describe('POST /api/teacher/banco-del-programa', () => {
  it('devuelve las del banco que hay, resolviendo el tema contra las unidades de la materia', async () => {
    const res = await pedir()
    expect(res.status).toBe(200)
    const cuerpo = await res.json()
    expect(cuerpo.disponible).toBe(true)
    expect(cuerpo.cuantas).toBe(4)
    expect(cuerpo.preguntas).toHaveLength(4)
    for (const p of cuerpo.preguntas) expect(p).toMatchObject({ topic: 'u-1-t-1', topicName: TEMA })
    expect(consultas.find((c) => c.texto.includes('FROM banco_programa_preguntas'))?.valores).toEqual([9, ['medidas de dispersion']])
  })

  it('la consulta de la materia pide todas las condiciones y va con quien pide', async () => {
    await pedir({ ...PEDIDO, userId: 'otra' })
    const c = consultas.find((q) => q.texto.includes('FROM teacher_programs'))!
    for (const condicion of ['t.user_id =', 't.personal = FALSE', "t.status = 'active'", 'programa_compartido_id', "pc.estado = 'publicado'", 'pc.institucion_id', 'i.portal_activo = TRUE', 'miembros_institucion', 'm.user_id = t.user_id']) {
      expect(c.texto).toContain(condicion)
    }
    expect(c.valores).toEqual([57, 'docente-1'])
  })

  it('no repite las elegidas a mano ni las de sus tareas', async () => {
    tareas = [{ questions: [{ question: `${ENUNCIADOS[0]}?` }] }, { questions: null }]
    const cuerpo = await (await pedir({ ...PEDIDO, previas: [{ question: `${ENUNCIADOS[1]}?` }] })).json()
    expect(cuerpo.preguntas.map((p: { question: string }) => p.question).sort()).toEqual([`${ENUNCIADOS[2]}?`, `${ENUNCIADOS[3]}?`].sort())
    expect(consultas.find((c) => c.texto.includes('FROM teacher_quizzes'))?.valores).toEqual(['docente-1', 57, 20])
  })

  it('L28: avisa `usadas` solo si las de sus tareas le restan', async () => {
    tareas = [{ questions: [{ question: `${ENUNCIADOS[0]}?` }] }]
    expect((await (await pedir()).json()).usadas).toBe(true)
    // Sacar una elegida a mano no es «ya usada»; y una tarea que no toca el stock tampoco.
    tareas = [{ questions: [{ question: 'Otra consigna que no está en el banco del programa' }] }]
    expect((await (await pedir({ ...PEDIDO, previas: [{ question: `${ENUNCIADOS[1]}?` }] })).json()).usadas).toBeUndefined()
    // Si alcanza para lo pedido aun sin las usadas, no hace falta decirlo.
    tareas = [{ questions: [{ question: `${ENUNCIADOS[0]}?` }] }]
    expect((await (await pedir({ ...PEDIDO, cantidad: 2 })).json()).usadas).toBeUndefined()
  })

  it('las previas de sus tareas llevan opciones y explicación, y tienen tope', async () => {
    tareas = [{ questions: Array.from({ length: 250 }, (_, i) => ({ question: `Previa ${i}`, options: ['a', 'b'], explanation: 'porque' })) }]
    const previas = await enunciadosDeSusTareas('docente-1', 57)
    expect(previas).toHaveLength(200)
    expect(previas[0]).toEqual({ question: 'Previa 0', options: ['a', 'b'], explanation: 'porque' })
  })

  it('si falla la lectura de la sesión: 503', async () => {
    h.getTeacherViewer.mockRejectedValue(new Error('la base no responde'))
    expect((await pedir()).status).toBe(503)
  })

  it('un tema que no es de la materia no trae nada', async () => {
    const cuerpo = await (await pedir({ ...PEDIDO, temas: [{ id: 'inventado', name: TEMA }] })).json()
    expect(cuerpo).toEqual({ disponible: true, preguntas: [], cuantas: 0 })
  })

  it('sin tipos usa la mezcla de la materia', async () => {
    const cuerpo = await (await pedir({ ...PEDIDO, tipos: [] })).json()
    expect(cuerpo.cuantas).toBe(4)
  })

  it.each(['MAESTRIA_BANCO_DEL_PROGRAMA', 'MAESTRIA_BANCO_EN_ARMAR'])('sin %s: disponible false sin tocar la base', async (variable) => {
    vi.stubEnv(variable, '')
    expect(await (await pedir()).json()).toEqual({ disponible: false })
    expect(h.sql).not.toHaveBeenCalled()
    expect(h.getTeacherViewer).not.toHaveBeenCalled()
  })

  it('sin docente: 401', async () => {
    h.getTeacherViewer.mockResolvedValue(null)
    expect((await pedir()).status).toBe(401)
    expect(h.sql).not.toHaveBeenCalled()
  })

  it('pedido inválido: 400 (más de 50, más de 50 previas, sin JSON)', async () => {
    expect((await pedir({ ...PEDIDO, cantidad: 51 })).status).toBe(400)
    expect((await pedir({ ...PEDIDO, previas: Array.from({ length: 51 }, () => ({ question: 'x' })) })).status).toBe(400)
    expect((await pedir('no es json')).status).toBe(400)
    expect(h.sql).not.toHaveBeenCalled()
  })

  it('si la materia no cumple, o su consulta falla (falta una migración): disponible false', async () => {
    materia = []
    expect(await (await pedir()).json()).toEqual({ disponible: false })
    falla = 'FROM teacher_programs'
    expect(await (await pedir()).json()).toEqual({ disponible: false })
  })

  it('sin la 080: disponible false', async () => {
    const antes = h.sql.getMockImplementation()!
    h.sql.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) =>
      partes.join('').includes('to_regclass') ? [{ preguntas: null, servidas: null, lotes: null }] : antes(partes, ...valores))
    expect(await (await pedir()).json()).toEqual({ disponible: false })
  })

  it.each(['FROM banco_programa_preguntas', 'FROM teacher_quizzes'])('si falla la lectura %s: 503', async (consulta) => {
    falla = consulta
    expect((await pedir()).status).toBe(503)
    expect(h.captureRouteFailure).toHaveBeenCalled()
  })
})

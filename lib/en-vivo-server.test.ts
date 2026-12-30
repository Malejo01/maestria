import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, datos } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  datos: {
    tabla060: 'progreso_en_vivo' as string | null,
    tabla057: 'respuestas_reveladas' as string | null,
    tipo: 'tarea',
    huella: 'una',
    miembros: [] as unknown[],
    reveladas: [] as unknown[],
    progreso: [] as unknown[],
  },
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (f: unknown[]) => f }))

import { guardarLatido, latidoPermitido, leerEnVivo, LATIDOS_POR_MINUTO, olvidarCuestionarios, olvidarLa060, olvidarLatidos, tieneLa060 } from './en-vivo-server'
import { olvidarLa057 } from './respuestas-reveladas-server'

const texto = (c: unknown[]) => (c[0] as TemplateStringsArray).join('?')
const textos = () => sqlMock.mock.calls.map(texto)

const preguntas = [
  { id: 'q1', type: 'multiple_choice', question: 'Primera', options: ['A', 'B'], correctAnswer: 1, topic: 't', topicName: 'T', explanation: 'x' },
  { id: 'q2', type: 'multiple_choice', question: 'Segunda', options: ['A', 'B'], correctAnswer: 0, topic: 't', topicName: 'T', explanation: 'x' },
]

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-06T10:05:00Z'))
  vi.clearAllMocks()
  olvidarLa060()
  olvidarLa057()
  olvidarLatidos()
  olvidarCuestionarios()
  Object.assign(datos, {
    tabla060: 'progreso_en_vivo',
    tabla057: 'respuestas_reveladas',
    tipo: 'tarea',
    huella: 'una',
    miembros: [
      { user_id: 'ana', display_name: 'Ana', intentos: 0 },
      { user_id: 'beto', display_name: 'Beto', intentos: 0 },
    ],
    reveladas: [{ user_id: 'ana', question_id: 'q1', intento_clave: 1, seleccion: { type: 'multiple_choice', value: 0 }, is_correct: false, creado_el: new Date('2026-12-06T10:00:00Z') }],
    progreso: [{ user_id: 'ana', question_id: 'q2', intento_clave: 1, respuesta: null, respondida: false, abierta_desde: new Date('2026-12-06T10:01:00Z'), actualizada_el: new Date('2026-12-06T10:01:00Z') }],
  })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes("to_regclass('progreso_en_vivo')")) return [{ tabla: datos.tabla060 }]
    if (q.includes("to_regclass('respuestas_reveladas')")) return [{ tabla: datos.tabla057 }]
    if (q.includes('FROM classroom_assignments a')) return [{ id: 7, quiz_id: 70, huella: datos.huella, tipo: datos.tipo, solo_user_id: null, solo_invitacion_id: null }]
    if (q.includes('FROM teacher_quizzes')) return [{ questions: preguntas, huella: datos.huella }]
    if (q.includes('FROM classroom_members')) return datos.miembros
    if (q.includes('FROM respuestas_reveladas')) return datos.reveladas
    if (q.includes('FROM progreso_en_vivo')) return datos.progreso
    return []
  })
})

describe('tieneLa060 (válvula)', () => {
  it('sin la tabla es «no» y no explota; con la tabla es «sí»', async () => {
    datos.tabla060 = null
    expect(await tieneLa060(1000)).toBe(false)
    olvidarLa060()
    datos.tabla060 = 'progreso_en_vivo'
    expect(await tieneLa060(1000)).toBe(true)
  })

  it('si la consulta falla, es «no»', async () => {
    sqlMock.mockRejectedValueOnce(new Error('boom'))
    expect(await tieneLa060()).toBe(false)
  })
})

describe('leerEnVivo', () => {
  it('arma la fila de cada alumno con 057 y 060, y pregunta sólo por esta tarea', async () => {
    const r = await leerEnVivo(3, 7)
    expect(r?.conProgreso).toBe(true)
    expect(r?.preguntas.map((p) => p.numero)).toEqual([1, 2])
    const ana = r!.alumnos.find((a) => a.userId === 'ana')!
    expect(ana.casillas.map((c) => [c.estado, c.acierto])).toEqual([['respondida', false], ['abierta', null]])
    expect(ana.abierta).toEqual({ numero: 2, desde: '2026-12-06T10:01:00.000Z' })
    expect(r!.alumnos.find((a) => a.userId === 'beto')!.estado).toBe('sin_empezar')
    const consultaDeFilas = sqlMock.mock.calls.filter((c) => /FROM (respuestas_reveladas|progreso_en_vivo)/.test(texto(c)))
    for (const c of consultaDeFilas) expect(c.slice(1)).toEqual([7])
  })

  it('sin la 060 usa sólo la 057: sin pregunta abierta y sin leer la tabla nueva', async () => {
    datos.tabla060 = null
    const r = await leerEnVivo(3, 7)
    expect(r?.conProgreso).toBe(false)
    expect(r!.alumnos[0].abierta).toBeNull()
    expect(r!.alumnos[0].casillas[0]).toMatchObject({ estado: 'respondida', acierto: false, respuesta: 'A' })
    expect(textos().some((q) => q.includes('FROM progreso_en_vivo'))).toBe(false)
  })

  it('un diagnóstico no lee la 057 ni muestra ✓/✗', async () => {
    datos.tipo = 'diagnostico'
    const r = await leerEnVivo(3, 7)
    expect(r?.tipo).toBe('diagnostico')
    expect(textos().some((q) => q.includes('FROM respuestas_reveladas'))).toBe(false)
  })

  it('mientras el cuestionario no cambia se trae una sola vez; si cambia, se vuelve a leer', async () => {
    const lecturas = () => textos().filter((q) => q.includes('SELECT questions')).length
    const primera = await leerEnVivo(3, 7)
    expect(await leerEnVivo(3, 7)).toMatchObject({ preguntas: primera!.preguntas })
    expect(lecturas()).toBe(1)
    expect(textos().find((q) => q.includes('FROM classroom_assignments a'))).not.toMatch(/q\.questions,/)
    datos.huella = 'otra'
    await leerEnVivo(3, 7)
    expect(lecturas()).toBe(2)
  })

  it('la tarea de otro grupo: null', async () => {
    sqlMock.mockImplementation(async () => [])
    expect(await leerEnVivo(3, 99)).toBeNull()
  })
})

describe('leerEnVivo · LS313 P2, las lecturas independientes salen juntas', () => {
  const LECTURAS = ['FROM classroom_members', 'FROM respuestas_reveladas', 'FROM progreso_en_vivo', 'FROM pistas_en_tareas']

  it('miembros, reveladas, progreso y pistas se piden sin esperar una a la otra, y el resultado es el mismo', async () => {
    // La 063 se recuerda como «no» unos minutos (módulo): se avanza el reloj para que la pregunte de nuevo.
    vi.setSystemTime(new Date('2026-12-06T11:00:00Z'))
    const previo = sqlMock.getMockImplementation()!
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes("to_regclass('pistas_en_tareas')")) return [{ tabla: 'pistas_en_tareas' }]
      if (q.includes('FROM pistas_en_tareas')) return [{ user_id: 'beto', question_id: 'q1', intento_clave: 1 }]
      return previo(partes)
    })
    const serie = await leerEnVivo(3, 7)

    // Ahora cada lectura espera una compuerta: si el código las encadena, sólo la primera llega a pedirse.
    olvidarLa060()
    olvidarLa057()
    vi.clearAllMocks()
    let abrir!: () => void
    const compuerta = new Promise<void>((r) => (abrir = r))
    const base = sqlMock.getMockImplementation()
    const pedidas: string[] = []
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      const esLectura = LECTURAS.find((l) => q.includes(l))
      if (esLectura) {
        pedidas.push(esLectura)
        await compuerta
      }
      return base!(partes)
    })
    const pendiente = leerEnVivo(3, 7)
    await vi.waitFor(() => expect([...pedidas].sort()).toEqual([...LECTURAS].sort()))
    abrir()
    expect(await pendiente).toEqual(serie)
  })

  it('con la 060 sin correr no hay lectura de progreso, y las otras tres siguen saliendo juntas', async () => {
    datos.tabla060 = null
    const r = await leerEnVivo(3, 7)
    expect(r?.conProgreso).toBe(false)
    expect(textos().some((q) => q.includes('FROM progreso_en_vivo'))).toBe(false)
    expect(textos().some((q) => q.includes('FROM respuestas_reveladas'))).toBe(true)
  })
})

describe('guardarLatido', () => {
  it('abre: inserta y, si ya estaba, reinicia abierta_desde', async () => {
    await guardarLatido({ userId: 'ana', assignmentId: 7, intentoClave: 1, questionId: 'q1', evento: 'abre' })
    const [c] = sqlMock.mock.calls
    expect(texto(c)).toContain('abierta_desde = NOW()')
    expect(c.slice(1)).toEqual(['ana', 7, 1, 'q1'])
  })

  it('responde: guarda la respuesta y no pisa la primera ya respondida', async () => {
    await guardarLatido({ userId: 'ana', assignmentId: 7, intentoClave: 1, questionId: 'q1', evento: 'responde', respuesta: { type: 'multiple_choice', value: 1 } })
    const [c] = sqlMock.mock.calls
    expect(texto(c)).toContain('WHEN progreso_en_vivo.respondida THEN progreso_en_vivo.respuesta')
    expect(c.slice(1)).toContain('{"type":"multiple_choice","value":1}')
  })
})

describe('latidoPermitido', () => {
  it('corta pasado el tope por minuto, por alumno, y vuelve a dejar pasar después', () => {
    for (let i = 0; i < LATIDOS_POR_MINUTO; i++) expect(latidoPermitido('ana', 1000)).toBe(true)
    expect(latidoPermitido('ana', 1500)).toBe(false)
    expect(latidoPermitido('beto', 1500)).toBe(true)
    expect(latidoPermitido('ana', 1000 + 61_000)).toBe(true)
  })
})

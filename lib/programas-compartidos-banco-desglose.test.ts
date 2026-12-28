import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, generateQuizMock } = vi.hoisted(() => ({ sqlMock: vi.fn(), generateQuizMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/quiz-generation', () => ({ generateQuiz: generateQuizMock }))
vi.mock('@/lib/verificar-pregunta', () => ({ esVerificable: (q: { type?: string }, o?: { paraElBanco?: boolean }) => q.type === 'multiple_choice' || (!!o?.paraElBanco && q.type === 'short_answer') }))

import {
  armarLote,
  casilleroDelMotivo,
  depsDelLoteDeLaRuta,
  olvidarLa080,
  desgloseVacio,
  generarTemaConIA,
  nombraUnaLetra,
  seleccionarTemas,
  textoDelDesglose,
  totalDelDesglose,
  type ContextoDelLote,
  type DepsDelLote,
  type ProgramaDelLote,
} from './programas-compartidos-banco-server'
import { estimarCostoDelBanco } from './programas-compartidos-banco'

const TEMARIO = [{ id: 'u-1', name: 'Límites', topics: [{ id: 'u-1-t-1', name: 'Tema A' }] }]
const PROGRAMA: ProgramaDelLote = { id: 7, slug: 'ficticio', nombre: 'Materia', carrera: '', nivel: 'Superior', anio: 1, institucionId: 3, temario: TEMARIO }
const COSTOS = { generacion: { mediana: 0.02, p90: 0.04 }, verificador: { mediana: 0.01, p90: 0.02 }, verificacionesPorGeneracion: 1 }
const temas = seleccionarTemas(TEMARIO, 1)

const ctx: ContextoDelLote = { señal: new AbortController().signal, modeloDeGeneracion: 'g', modeloDelVerificador: 'v', cobrar: () => 0 }
const mc = (n: number) => ({ type: 'multiple_choice', question: `pregunta ${n}`, options: ['a', 'b'], correctAnswer: 0 })

beforeEach(() => vi.clearAllMocks())

describe('COM2i: el desglose de descartes', () => {
  it('casilleroDelMotivo atribuye cada motivo y manda lo demás a otros', () => {
    expect(casilleroDelMotivo('clave_dudosa')).toBe('verificador')
    expect(casilleroDelMotivo('repetida')).toBe('dedup')
    expect(casilleroDelMotivo('plantilla_repetida')).toBe('dedup')
    expect(casilleroDelMotivo('consigna-sin-formato')).toBe('bw0')
    expect(casilleroDelMotivo('tipo-no-pedido')).toBe('tipoNoPedido')
    expect(casilleroDelMotivo('calidad:x')).toBe('otros')
    expect(casilleroDelMotivo('mas-de-un-valor')).toBe('otros')
  })

  it('el texto nombra solo los motivos con algo', () => {
    expect(textoDelDesglose({ ...desgloseVacio(), verificador: 2, dedup: 1, bw0: 1 })).toBe('4 descartadas (verificador 2, dedup 1, BW0 1)')
    expect(textoDelDesglose(desgloseVacio())).toBe('0 descartadas')
  })

  it('generarTemaConIA cuenta cada motivo donde corresponde y la suma da descartadas', async () => {
    const estados = new Map<string, string>()
    generateQuizMock.mockImplementation(async (_i, _u, observar, extra) => {
      for (const m of ['clave_dudosa', 'clave_dudosa', 'repetida', 'plantilla_repetida', 'consigna-sin-formato', 'tipo-no-pedido', 'calidad:algo']) observar.descarte({}, m)
      // Una verificable sin veredicto «ok» (verificador) y una que sí entra.
      extra.enVivo.alPregunta({ id: '1', indice: 0, pregunta: mc(1) })
      extra.verificador.alVeredicto({ pregunta: mc(2), estado: 'ok', rehecha: false })
      extra.enVivo.alPregunta({ id: '2', indice: 1, pregunta: mc(2) })
      // Una que salió «sin verificar».
      extra.enVivo.alPregunta({ id: '3', indice: 2, pregunta: mc(3), sinVerificar: true })
      void estados
    })
    const r = await generarTemaConIA({ programa: PROGRAMA, tema: temas[0], cantidad: 5, previas: [], ctx })
    expect(r.preguntas).toHaveLength(1)
    expect(r.desglose).toEqual({ ...desgloseVacio(), verificador: 4, dedup: 2, bw0: 1, tipoNoPedido: 1, otros: 1 })
    expect(totalDelDesglose(r.desglose!)).toBe(r.descartadas)
    expect(r.descartadas).toBe(9)
  })
})

describe('COM2i: armarLote suma el desglose', () => {
  function deps(generar: DepsDelLote['generarTema'], sumar: DepsDelLote['sumar'], logs: string[] = []): DepsDelLote & { cierre: Record<string, unknown> } {
    const cierre: Record<string, unknown> = {}
    return {
      cierre,
      modeloPara: () => ({ proveedor: 'anthropic', id: 'claude' }),
      stockDeTema: async () => ({ activas: 0, previas: [] }),
      abrirLote: async () => 1,
      cerrarLote: async (_id, c) => void Object.assign(cierre, c),
      sumar,
      generarTema: generar,
      precio: () => 0,
      anotarUso: async () => {},
      log: (m) => void logs.push(m),
    }
  }
  const estimacion = estimarCostoDelBanco({ temas: 1, porTema: 15, costos: COSTOS })
  const entrada = { programa: PROGRAMA, temas, unidad: 1, maxUsd: 5, usuario: 'x', estimacion }
  const pregs = (n: number) => Array.from({ length: n }, (_, i) => ({ unidadNombre: 'Límites', temaNombre: 'Tema A', pregunta: mc(i), verificacion: 'ok' as const, modelo: 'g' }))

  it('suma lo del generador y lo que no entró por ya estar en el banco; el total guardado no cambia', async () => {
    const logs: string[] = []
    const d = deps(
      async () => ({ preguntas: pregs(5), descartadas: 3, desglose: { ...desgloseVacio(), verificador: 2, dedup: 1 } }),
      async () => ({ nuevas: 2, repetidas: 2, parecidas: 1, noAptas: {} }),
      logs,
    )
    const r = await armarLote(entrada, d)
    expect(r.descartadas).toBe(6)
    expect(r.desglose).toEqual({ ...desgloseVacio(), verificador: 2, dedup: 1, yaEnElBanco: 3 })
    expect(totalDelDesglose(r.desglose)).toBe(r.descartadas)
    expect(d.cierre.descartadas).toBe(6)
    expect(logs.join('\n')).toContain('2 nuevas, 6 descartadas (verificador 2, dedup 1, ya en el banco 3)')
  })

  it('lo no atribuible va a otros: sin desglose del generador, y lo que no entró sin ser repetida', async () => {
    const d = deps(
      async () => ({ preguntas: pregs(4), descartadas: 5 }),
      async () => ({ nuevas: 1, repetidas: 1, parecidas: 0, noAptas: { 'sin-verificar': 2 } }),
    )
    const r = await armarLote(entrada, d)
    expect(r.descartadas).toBe(8)
    expect(r.desglose).toEqual({ ...desgloseVacio(), yaEnElBanco: 1, reglas: 2, otros: 5 })
    expect(totalDelDesglose(r.desglose)).toBe(8)
  })

  it('un desglose del generador que no suma su total deja la diferencia en otros', async () => {
    const d = deps(
      async () => ({ preguntas: [], descartadas: 4, desglose: { ...desgloseVacio(), bw0: 1 } }),
      async () => ({ nuevas: 0, repetidas: 0, parecidas: 0, noAptas: {} }),
    )
    const r = await armarLote(entrada, d)
    expect(r.desglose).toEqual({ ...desgloseVacio(), bw0: 1, otros: 3 })
    expect(totalDelDesglose(r.desglose)).toBe(r.descartadas)
  })
})

describe('L13.3-b: reglas, vencidas y sobrantes', () => {
  it('cada motivo nuevo tiene su casillero', () => {
    expect(casilleroDelMotivo('no-apta:clave')).toBe('reglas')
    expect(casilleroDelMotivo('no-apta:letra-en-explicacion')).toBe('reglas')
    expect(casilleroDelMotivo('parecida-a-previa')).toBe('dedup')
    expect(casilleroDelMotivo('vencida')).toBe('vencido')
    expect(casilleroDelMotivo('sobrante')).toBe('sobrante')
    expect(textoDelDesglose({ ...desgloseVacio(), reglas: 1, vencido: 2, sobrante: 1 })).toBe('4 descartadas (vencidas 2, reglas 1, sobrantes 1)')
  })

  it('nombraUnaLetra: solo cuando la explicación señala una opción por su letra', () => {
    for (const texto of [
      'La respuesta correcta es la B.',
      'Por eso la opción C es la que vale.',
      'La B es la correcta.',
      'La opción correcta es A: las demás no cumplen.',
      'La respuesta correcta es D',
    ]) expect(nombraUnaLetra(texto), texto).toBe(true)
    for (const texto of [
      'A medida que crece x, crece f(x).',
      'La probabilidad P(A) es 0,5.',
      'El conjunto A está contenido en B.',
      'La respuesta es a la vez única y positiva.',
      'La respuesta correcta es A ∪ B.',
      'La vitamina C es hidrosoluble.',
      'Sube el consumo (C) y baja el ahorro.',
      'Con base por altura sale el área (A).',
      'Lo dice el inciso a) del artículo 5.',
      'En la fórmula la letra D representa la demanda.',
      'La respuesta es A y B',
      'Respuesta: A mayor temperatura, más presión.',
      'La opción A o la B sirven igual.',
      'La respuesta correcta es A ⊂ B.',
      'La respuesta correcta es A \\cup B.',
      'La opción B representa el costo.',
      'La opción A mayor que cero no existe.',
      'La opción correcta es Cuatro.',
      '',
    ]) expect(nombraUnaLetra(texto), texto).toBe(false)
  })

  it('generarTemaConIA pasa las dos opciones: no apta por las reglas del banco o por nombrar una letra', async () => {
    let opciones: Record<string, unknown> = {}
    generateQuizMock.mockImplementation(async (_i, _u, _o, extra) => void (opciones = extra))
    await generarTemaConIA({ programa: PROGRAMA, tema: temas[0], cantidad: 1, previas: [], ctx })
    expect(opciones.firmasDeLasPrevias).toBe(true)
    const apta = opciones.descartarAntesDeVerificar as (p: Record<string, unknown>) => string | null
    const q = { type: 'multiple_choice', question: '¿Qué opción nombra a la segunda letra griega?', options: ['Alfa', 'Beta', 'Gama', 'Rota'], correctAnswer: 1, explanation: 'Porque sí.' }
    expect(apta(q)).toBeNull()
    expect(apta({ ...q, explanation: 'La respuesta correcta es la B.' })).toBe('letra-en-explicacion')
    expect(apta({ ...q, question: '' })).toBe('forma')
  })

  it('solo el plazo vencido es «vencido»; `despuesDeVerificar` cuenta solo lo que tuvo veredicto', async () => {
    generateQuizMock.mockImplementation(async (_i, _u, observar, extra) => {
      const [verificada, mala, sinMirar, vencida] = [mc(1), mc(2), mc(3), mc(4)]
      extra.verificador.alVeredicto({ pregunta: verificada, estado: 'ok', rehecha: false })
      extra.verificador.alVeredicto({ pregunta: mala, estado: 'mal', rehecha: false, causa: 'ciego' })
      extra.verificador.alVeredicto({ pregunta: vencida, estado: 'sin_verificar', rehecha: false, causa: 'vencido' })
      observar.descarte(verificada, 'sobrante')
      observar.descarte(mala, 'clave_dudosa')
      observar.descarte(sinMirar, 'sobrante')
      observar.descarte(vencida, 'vencida')
      observar.descarte(mc(9), 'sin-veredicto')
      // Retenidas que se entregan igual: el banco las tira según la causa.
      extra.verificador.alVeredicto({ pregunta: mc(5), estado: 'sin_verificar', rehecha: false, causa: 'vencido' })
      extra.enVivo.alPregunta({ id: '1', indice: 0, pregunta: mc(5) })
      extra.verificador.alVeredicto({ pregunta: mc(6), estado: 'sin_verificar', rehecha: false, causa: null })
      extra.enVivo.alPregunta({ id: '2', indice: 1, pregunta: mc(6) })
    })
    const r = await generarTemaConIA({ programa: PROGRAMA, tema: temas[0], cantidad: 5, previas: [], ctx })
    expect(r.desglose).toEqual({ ...desgloseVacio(), verificador: 3, vencido: 2, sobrante: 2 })
    expect(r.descartadas).toBe(7)
    expect(r.despuesDeVerificar).toBe(2)
  })

  it('armarLote: el desglose suma `descartadas`, y `despuesDeVerificar` suma las del generador y las verificadas que no entraron', async () => {
    const d: DepsDelLote = {
      modeloPara: () => ({ proveedor: 'anthropic', id: 'claude' }),
      stockDeTema: async () => ({ activas: 0, previas: [] }),
      abrirLote: async () => 1,
      cerrarLote: async () => {},
      sumar: async () => ({ nuevas: 1, repetidas: 1, parecidas: 0, noAptas: { clave: 1 } }),
      generarTema: async () => ({
        preguntas: [1, 2, 3, 4].map((i) => ({ unidadNombre: 'Límites', temaNombre: 'Tema A', pregunta: mc(i), verificacion: 'ok' as const, modelo: 'g' })),
        descartadas: 10,
        desglose: { ...desgloseVacio(), verificador: 2, vencido: 1, sobrante: 3, reglas: 2, dedup: 2 },
        despuesDeVerificar: 4,
      }),
      precio: () => 0,
      anotarUso: async () => {},
      log: () => {},
    }
    const r = await armarLote({ programa: PROGRAMA, temas, unidad: 1, maxUsd: 5, usuario: 'x', estimacion: estimarCostoDelBanco({ temas: 1, porTema: 15, costos: COSTOS }) }, d)
    expect(r.descartadas).toBe(13)
    expect(totalDelDesglose(r.desglose)).toBe(13)
    expect(r.desglose).toEqual({ ...desgloseVacio(), verificador: 2, vencido: 1, sobrante: 3, reglas: 3, dedup: 2, yaEnElBanco: 1, otros: 1 })
    // Las 3 que no entraron venían con veredicto «ok».
    expect(r.despuesDeVerificar).toBe(4 + 3)
  })

  it('lo que no entró sin verificador de por medio (`no_aplica`) no cuenta como «después de verificar»', async () => {
    const d: DepsDelLote = {
      modeloPara: () => ({ proveedor: 'anthropic', id: 'claude' }),
      stockDeTema: async () => ({ activas: 0, previas: [] }),
      abrirLote: async () => 1,
      cerrarLote: async () => {},
      sumar: async () => ({ nuevas: 0, repetidas: 2, parecidas: 0, noAptas: {} }),
      generarTema: async () => ({
        preguntas: [1, 2].map((i) => ({ unidadNombre: 'Límites', temaNombre: 'Tema A', pregunta: mc(i), verificacion: 'no_aplica' as const, modelo: 'g' })),
        descartadas: 0,
        desglose: desgloseVacio(),
      }),
      precio: () => 0,
      anotarUso: async () => {},
      log: () => {},
    }
    const r = await armarLote({ programa: PROGRAMA, temas, unidad: 1, maxUsd: 5, usuario: 'x', estimacion: estimarCostoDelBanco({ temas: 1, porTema: 15, costos: COSTOS }) }, d)
    expect(r.descartadas).toBe(2)
    expect(r.despuesDeVerificar).toBe(0)
  })

  it('las previas de un tema traen todas las activas, también las que ya no son aptas', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      if (q.includes('SELECT id, tema_clave')) return [{ id: 1, tema_clave: 'tema a', pregunta: { type: 'multiple_choice', question: 'Vieja no apta 7 · 8' } }]
      return []
    })
    olvidarLa080()
    const d = depsDelLoteDeLaRuta({ modeloPara: () => ({ proveedor: 'anthropic', id: 'claude' }), generarTema: async () => ({ preguntas: [], descartadas: 0 }) })
    expect((await d.stockDeTema(7, 'tema a')).previas).toEqual(['Vieja no apta 7 · 8'])
  })
})

describe('L31-b: el armado prende la revisión de las cortas', () => {
  const corta = (n: number) => ({ type: 'short_answer', question: `corta ${n}`, acceptedAnswers: ['uno'], explanation: 'x' })

  it('pide `paraElBanco`, suma las formas que faltan y solo deja entrar la que salió «ok»', async () => {
    let paraElBanco: unknown
    generateQuizMock.mockImplementation(async (_i, _u, _o, extra) => {
      paraElBanco = extra.verificador.paraElBanco
      const [buena, sinMirar] = [corta(1), corta(2)]
      extra.verificador.alVeredicto({ pregunta: buena, estado: 'ok', rehecha: false, aceptadas: ['uno', 'el uno'] })
      extra.enVivo.alPregunta({ id: '1', indice: 0, pregunta: { ...buena } })
      extra.enVivo.alPregunta({ id: '2', indice: 1, pregunta: sinMirar })
    })
    const r = await generarTemaConIA({ programa: PROGRAMA, tema: temas[0], cantidad: 2, previas: [], ctx })
    expect(paraElBanco).toBe(true)
    expect(r.preguntas).toHaveLength(1)
    expect(r.preguntas[0]).toMatchObject({ verificacion: 'ok', pregunta: { acceptedAnswers: ['uno', 'el uno'] } })
    expect(r.descartadas).toBe(1)
  })
})

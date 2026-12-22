import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, generateQuizMock } = vi.hoisted(() => ({ sqlMock: vi.fn(), generateQuizMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/quiz-generation', () => ({ generateQuiz: generateQuizMock }))
vi.mock('@/lib/verificar-pregunta', () => ({ esVerificable: (q: { type?: string }) => q.type === 'multiple_choice' }))

import {
  armarLote,
  casilleroDelMotivo,
  desgloseVacio,
  generarTemaConIA,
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
    expect(r.desglose).toEqual({ verificador: 4, dedup: 2, bw0: 1, tipoNoPedido: 1, yaEnElBanco: 0, otros: 1 })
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
    expect(r.desglose).toEqual({ verificador: 2, dedup: 1, bw0: 0, tipoNoPedido: 0, yaEnElBanco: 3, otros: 0 })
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
    expect(r.desglose).toEqual({ verificador: 0, dedup: 0, bw0: 0, tipoNoPedido: 0, yaEnElBanco: 1, otros: 7 })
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

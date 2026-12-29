import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, capturar } = vi.hoisted(() => ({ sqlMock: vi.fn(), capturar: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: capturar }))

import {
  armarLote,
  bancoDelProgramaPrendido,
  olvidarLa080,
  LIMITE_DE_PREGUNTAS_POR_TEMA_PARA_ADMIN,
  preguntasActivasDelPrograma,
  preguntasRetiradasDelPrograma,
  retirarVarias,
  reactivar,
  rescatarLotesColgados,
  preguntasDelTema,
  retirar,
  seleccionarTemas,
  stockCompletoDelPrograma,
  topeDelLote,
  type DepsDelLote,
  type ProgramaDelLote,
} from './programas-compartidos-banco-server'
import { elegirDelBanco } from './programas-compartidos-banco-elegir'
import { claveDeTema, estimarCostoDelBanco, type TemaDelBanco } from './programas-compartidos-banco'

// Datos ficticios.
const TEMARIO = [
  { id: 'u-1', name: 'Límites', topics: [{ id: 'u-1-t-1', name: 'Tema A' }] },
  { id: 'u-2', name: 'Derivadas', topics: [{ id: 'u-2-t-1', name: 'Tema C' }] },
]
const PROGRAMA: ProgramaDelLote = { id: 7, slug: 'ficticio', nombre: 'Materia ficticia', carrera: '', nivel: 'Superior', anio: 1, institucionId: 3, temario: TEMARIO }
const COSTOS = { generacion: { mediana: 0.02, p90: 0.04 }, verificador: { mediana: 0.01, p90: 0.02 }, verificacionesPorGeneracion: 1 }

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa080()
})

describe('las variables del banco (COM2g)', () => {
  it('el banco solo está prendido con MAESTRIA_BANCO_DEL_PROGRAMA=1', () => {
    expect(bancoDelProgramaPrendido({})).toBe(false)
    expect(bancoDelProgramaPrendido({ MAESTRIA_BANCO_DEL_PROGRAMA: '0' })).toBe(false)
    expect(bancoDelProgramaPrendido({ MAESTRIA_BANCO_DEL_PROGRAMA: '1' })).toBe(true)
  })
  it('sin la variable del tope, o con una que no es un número mayor que 0, no hay tope (y no hay botón)', () => {
    expect(topeDelLote({})).toBeNull()
    expect(topeDelLote({ MAESTRIA_BANCO_TOPE_USD_POR_LOTE: '' })).toBeNull()
    expect(topeDelLote({ MAESTRIA_BANCO_TOPE_USD_POR_LOTE: 'abc' })).toBeNull()
    expect(topeDelLote({ MAESTRIA_BANCO_TOPE_USD_POR_LOTE: '0' })).toBeNull()
    expect(topeDelLote({ MAESTRIA_BANCO_TOPE_USD_POR_LOTE: '-1' })).toBeNull()
    expect(topeDelLote({ MAESTRIA_BANCO_TOPE_USD_POR_LOTE: '1.5' })).toBe(1.5)
  })
})

describe('seleccionarTemas (compartida entre el script y la ruta)', () => {
  it('sin unidad son todos; con unidad, los de esa unidad desde 1', () => {
    expect(seleccionarTemas(TEMARIO, null).map((t) => t.temaNombre)).toEqual(['Tema A', 'Tema C'])
    expect(seleccionarTemas(TEMARIO, 2).map((t) => t.temaNombre)).toEqual(['Tema C'])
    expect(() => seleccionarTemas(TEMARIO, 3)).toThrow(/unidad/)
  })
})

describe('armarLote: el plazo interno (COM2g)', () => {
  function deps(): DepsDelLote & { cierre: { estado?: string } } {
    const cierre: { estado?: string } = {}
    return {
      cierre,
      modeloPara: () => ({ proveedor: 'anthropic', id: 'claude-haiku-5-5' }),
      stockDeTema: async () => ({ activas: 0, previas: [] }),
      abrirLote: async () => 1,
      cerrarLote: async (_id, c) => {
        cierre.estado = c.estado
      },
      sumar: async (_p, preguntas) => ({ nuevas: preguntas.length, repetidas: 0, parecidas: 0, noAptas: {} }),
      // Un tema que no termina nunca: solo la señal lo corta.
      generarTema: ({ ctx }) => new Promise((resolver) => ctx.señal.addEventListener('abort', () => resolver({ preguntas: [], descartadas: 0 }))),
      precio: () => 0.01,
      anotarUso: async () => {},
      log: () => {},
    }
  }
  const temas: TemaDelBanco[] = seleccionarTemas(TEMARIO, 1)
  const estimacion = estimarCostoDelBanco({ temas: 1, porTema: 15, costos: COSTOS })

  it('si abrir el lote falla (409), los manejadores de señal se sueltan igual', async () => {
    const d = deps()
    const soltar = vi.fn()
    d.alInterrumpir = () => soltar
    d.abrirLote = async () => {
      throw new Error('ya hay un lote')
    }
    await expect(armarLote({ programa: PROGRAMA, temas, unidad: 1, maxUsd: 5, usuario: 'admin-ficticio', estimacion, plazoMs: 1000 }, d)).rejects.toThrow('ya hay un lote')
    expect(soltar).toHaveBeenCalledTimes(1)
    expect(d.cierre.estado).toBeUndefined() // no hay lote que cerrar
  })

  it('si pasa el plazo, el lote se corta y queda «cortado»', async () => {
    const d = deps()
    const r = await armarLote({ programa: PROGRAMA, temas, unidad: 1, maxUsd: 5, usuario: 'admin-ficticio', estimacion, plazoMs: 20 }, d)
    expect(r.estado).toBe('cortado')
    expect(d.cierre.estado).toBe('cortado')
  })
})

describe('«Retirar» y el stock (COM2g)', () => {
  /** Una base en memoria: las filas del banco y qué consultas las leen o las cambian. */
  function baseConPreguntas() {
    const filas = [1, 2, 3].map((id) => ({
      id,
      programa_id: 7,
      tema_clave: claveDeTema('Tema A'),
      tema_nombre: 'Tema A',
      unidad_clave: claveDeTema('Límites'),
      tipo: 'multiple_choice',
      pregunta: { type: 'multiple_choice', question: `¿Cuánto es ${id * 11} más ${id * 7}?`, options: ['a1', 'b2', 'c3', 'd4'], correctAnswer: 1, explanation: 'porque sí' },
      huella: `huella-${id}-abcdef`,
      firma_numerica: null,
      verificacion: 'ok',
      estado: 'activa' as 'activa' | 'retirada',
    }))
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = partes.join('?')
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      if (q.includes('UPDATE banco_programa_preguntas')) {
        const [motivo, id, programaId] = valores as [string, number, number | null]
        const f = filas.find((x) => x.id === id && x.estado === 'activa' && (programaId == null || x.programa_id === programaId))
        if (!f) return []
        f.estado = 'retirada'
        void motivo
        return [{ id }]
      }
      if (q.includes('FROM banco_programa_preguntas') && q.includes("estado = 'activa'") && q.includes('tema_clave =')) return filas.filter((f) => f.estado === 'activa')
      return []
    })
    return filas
  }
  const pedido = (stock: Awaited<ReturnType<typeof preguntasDelTema>>) =>
    elegirDelBanco({
      stock,
      servidas: [],
      previas: [],
      temas: [{ id: 'u-1-t-1', name: 'Tema A' }],
      cantidad: 3,
      tipos: ['multiple_choice'],
      azar: () => 0.5,
    })

  it('la pregunta pasa a retirada y elegirDelBanco ya no la elige', async () => {
    baseConPreguntas()
    const antes = await preguntasDelTema(7, claveDeTema('Tema A'))
    expect(pedido(antes).ok).toBe(true)

    expect(await retirar(2, 'la reportó una alumna', 7)).toBe(true)

    const despues = await preguntasDelTema(7, claveDeTema('Tema A'))
    expect(despues.map((p) => p.id)).toEqual([1, 3])
    const eleccion = pedido(despues)
    expect(eleccion.ok).toBe(false)
  })

  it('con otro programa en el pedido no retira nada (la pregunta es de otro programa)', async () => {
    const filas = baseConPreguntas()
    expect(await retirar(2, 'x', 99)).toBe(false)
    expect(filas.every((f) => f.estado === 'activa')).toBe(true)
  })

  it('el stock completo cuenta activas y retiradas por tema, con un tema que solo tiene retiradas', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      if (q.includes('GROUP BY')) {
        return [
          { tema_clave: 'tema a', tema_nombre: 'Tema A', unidad_clave: 'limites', activas: '12', retiradas: '1' },
          { tema_clave: 'tema viejo', tema_nombre: 'Tema viejo', unidad_clave: 'limites', activas: '0', retiradas: '2' },
        ]
      }
      return []
    })
    expect(await stockCompletoDelPrograma(7)).toEqual([
      { temaClave: 'tema a', temaNombre: 'Tema A', unidadClave: 'limites', activas: 12, retiradas: 1 },
      { temaClave: 'tema viejo', temaNombre: 'Tema viejo', unidadClave: 'limites', activas: 0, retiradas: 2 },
    ])
  })

  it('L31-d: el stock completo descuenta las activas que ya no son aptas, y las retiradas no cambian', async () => {
    const mc = (question: string) => ({ type: 'multiple_choice', question, options: ['a1', 'b2', 'c3', 'd4'], correctAnswer: 1, explanation: 'porque sí' })
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      return [
        { tema_clave: 'tema a', tema_nombre: 'Tema A', unidad_clave: 'limites', activas: '2', retiradas: '3', preguntas: [mc('¿Cuál es la capital de Bolivia?'), mc('¿Cuál es la palabra subrayada?')] },
        { tema_clave: 'tema viejo', tema_nombre: 'Tema viejo', unidad_clave: 'limites', activas: '0', retiradas: '2', preguntas: null },
      ]
    })
    expect(await stockCompletoDelPrograma(7)).toEqual([
      { temaClave: 'tema a', temaNombre: 'Tema A', unidadClave: 'limites', activas: 1, retiradas: 3 },
      { temaClave: 'tema viejo', temaNombre: 'Tema viejo', unidadClave: 'limites', activas: 0, retiradas: 2 },
    ])
    const consulta = sqlMock.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?')).find((t) => t.includes('GROUP BY')) as string
    expect(consulta).toMatch(/jsonb_agg\(pregunta\) FILTER \(WHERE estado = 'activa'\) AS preguntas/)
  })

  it('la lista para retirar trae solo las activas, con el id y la huella a la vista (y, COM9d, la respuesta escrita; L12.2, la pregunta entera para «Ver completa»)', async () => {
    baseConPreguntas()
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      return [{ id: 4, tema_clave: 'tema a', tipo: 'multiple_choice', pregunta: { question: '¿Cuánto es 2 más 2?', correctAnswer: 1 }, huella: 'abcdef123456' }]
    })
    const lista = await preguntasActivasDelPrograma(7)
    expect(lista).toEqual([{ id: 4, temaClave: 'tema a', tipo: 'multiple_choice', texto: '¿Cuánto es 2 más 2?', huella: 'abcdef123456', respuesta: '1', completa: { question: '¿Cuánto es 2 más 2?', correctAnswer: 1 } }])
  })

  it('la lista para retirar trae como mucho 50 por tema (el límite está en la consulta)', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = partes.join('?')
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      expect(q).toMatch(/PARTITION BY tema_clave/)
      expect(valores).toContain(LIMITE_DE_PREGUNTAS_POR_TEMA_PARA_ADMIN)
      return []
    })
    expect(LIMITE_DE_PREGUNTAS_POR_TEMA_PARA_ADMIN).toBe(50)
    await preguntasActivasDelPrograma(7)
    expect(sqlMock.mock.calls.length).toBeGreaterThan(1)
  })

  it('COM9d: la lista del admin trae la respuesta correcta escrita (solo para el admin)', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      if (partes.join('?').includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      return [{ id: 4, tema_clave: 'tema a', tipo: 'multiple_choice', pregunta: { question: 'q', options: ['uno', 'cuatro'], correctAnswer: 1 }, huella: 'h' }]
    })
    expect((await preguntasActivasDelPrograma(7))[0].respuesta).toBe('cuatro')
  })

  it('COM9d: preguntasRetiradasDelPrograma lee solo las retiradas del programa, con tope por tema', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = partes.join('?')
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      expect(q).toMatch(/estado = 'retirada'/)
      expect(q).toMatch(/PARTITION BY tema_clave/)
      expect(valores).toContain(7)
      return [{ id: 8, tema_clave: 'tema a', tipo: 'true_false', pregunta: { question: 'q', correctAnswer: false }, huella: 'h' }]
    })
    expect(await preguntasRetiradasDelPrograma(7)).toEqual([{ id: 8, temaClave: 'tema a', tipo: 'true_false', texto: 'q', huella: 'h', respuesta: 'Falso', completa: { question: 'q', correctAnswer: false }, motivo: '' }])
  })

  it('COM9d: reactivar solo toca una retirada de ESE programa', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = partes.join('?')
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      expect(q).toMatch(/SET estado = 'activa'/)
      expect(q).toMatch(/estado = 'retirada'/)
      expect(q).toMatch(/programa_id = /)
      expect(valores).toEqual(expect.arrayContaining([2, 7]))
      return [{ id: 2 }]
    })
    expect(await reactivar(2, 7)).toBe(true)
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('to_regclass') ? [{ preguntas: 'a', servidas: 'b', lotes: 'c' }] : []))
    expect(await reactivar(2, 99)).toBe(false)
  })

  it('L12.2: retirarVarias es una sola sentencia, solo activas de ESE programa, y devuelve cuántas cambió', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = partes.join('?')
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      expect(q).toMatch(/SET estado = 'retirada'/)
      expect(q).toMatch(/estado = 'activa'/)
      expect(q).toMatch(/programa_id = /)
      expect(q).toMatch(/id = ANY/)
      expect(valores).toEqual(['motivo', [2, 3, 4], 7])
      return [{ id: 2 }, { id: 3 }]
    })
    expect(await retirarVarias([2, 3, 4], 'motivo', 7)).toBe(2)
    expect(sqlMock.mock.calls.filter((c) => (c[0] as TemplateStringsArray).join('?').includes('UPDATE'))).toHaveLength(1)
  })

  it('L12.2: retirarVarias devuelve null si no pudo (sin la 080 o si la consulta falla)', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      if (partes.join('?').includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      throw new Error('se cayó')
    })
    expect(await retirarVarias([1], 'm', 7)).toBeNull()
  })

  it('rescatarLotesColgados pasa a fallido los corriendo de ese programa de más de 15 minutos y dice cuántos', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('to_regclass') ? [{ preguntas: 'a', servidas: 'b', lotes: 'c' }] : [{ id: 3 }]))
    expect(await rescatarLotesColgados(7)).toBe(1)
    const q = sqlMock.mock.calls.find((c) => (c[0] as TemplateStringsArray).join('?').includes('UPDATE banco_programa_lotes'))!
    expect((q[0] as TemplateStringsArray).join('?')).toMatch(/estado = 'corriendo'/)
    expect(q.slice(1)).toEqual([7, 15])
  })

  it('sin la 080 todo vuelve vacío y no lanza', async () => {
    sqlMock.mockImplementation(async () => [{ preguntas: null, servidas: null, lotes: null }])
    expect(await stockCompletoDelPrograma(7)).toEqual([])
    expect(await preguntasActivasDelPrograma(7)).toEqual([])
    expect(await retirar(1, 'x', 7)).toBe(false)
  })
})

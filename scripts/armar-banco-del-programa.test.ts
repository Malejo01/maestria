import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  ejecutar,
  MINUTOS_PARA_RESCATAR_UN_LOTE,
  escribirUso,
  leerArgumentos,
  seleccionarTemas,
  type ContextoDelLote,
  type DepsDelScript,
  type ProgramaDelLote,
} from './armar-banco-del-programa'
import type { CostosDelBanco, TemaDelBanco } from '../lib/programas-compartidos-banco'
import type { PreguntaParaSumar } from '../lib/programas-compartidos-banco-server'

// Datos ficticios.
const PROGRAMA: ProgramaDelLote = {
  id: 7,
  slug: 'stg-com2-ficticio',
  nombre: 'Matemática ficticia',
  carrera: '',
  nivel: 'Superior',
  anio: 1,
  institucionId: 3,
  temario: [
    { id: 'u-1', name: 'Límites', topics: [{ id: 'u-1-t-1', name: 'Tema A' }, { id: 'u-1-t-2', name: 'Tema B' }] },
    { id: 'u-2', name: 'Derivadas', topics: [{ id: 'u-2-t-1', name: 'Tema C' }] },
  ],
}
// Costos inventados: una generación 0,02 + 1 verificación de 0,01.
const COSTOS: CostosDelBanco = { generacion: { mediana: 0.02, p90: 0.04 }, verificador: { mediana: 0.01, p90: 0.02 }, verificacionesPorGeneracion: 1 }

const unaPregunta = (n: number): PreguntaParaSumar => ({
  unidadNombre: 'Límites',
  temaNombre: 'Tema A',
  pregunta: { type: 'multiple_choice', question: `¿Cuánto es ${n} + ${n}?`, options: ['1', '2', '3', '4'], correctAnswer: 0, explanation: 'x' },
  verificacion: 'ok',
  modelo: 'claude-haiku-5-5',
})

interface Registro {
  llamadasAModelo: string[]
  generados: string[]
  sumadas: PreguntaParaSumar[][]
  usos: unknown[]
  interrumpir?: () => void
  desregistrado: number
  rescates: number[]
  lotes: { abierto?: Record<string, unknown>; cerrado?: Record<string, unknown> }
}

function deps(opciones: {
  proveedor?: 'google' | 'anthropic'
  porLlamada?: number
  interrumpirEnLaLlamada?: number
  llamadasPorTema?: number
  sinLote?: boolean
} = {}): { deps: DepsDelScript; reg: Registro } {
  const reg: Registro = { llamadasAModelo: [], generados: [], sumadas: [], usos: [], lotes: {}, desregistrado: 0, rescates: [] }
  const porLlamada = opciones.porLlamada ?? 0.4
  const d: DepsDelScript = {
    modeloPara: vi.fn((uso: string) => {
      reg.llamadasAModelo.push(uso)
      return { proveedor: opciones.proveedor ?? 'anthropic', id: 'claude-haiku-5-5' }
    }),
    cargarPrograma: async (clave) => (clave === PROGRAMA.slug || clave === String(PROGRAMA.id) ? PROGRAMA : null),
    costos: async () => COSTOS,
    stockDeTema: async () => ({ activas: 0, previas: [] }),
    abrirLote: async (l) => {
      reg.lotes.abierto = l as unknown as Record<string, unknown>
      return 11
    },
    cerrarLote: async (_id, c) => {
      reg.lotes.cerrado = c as unknown as Record<string, unknown>
    },
    sumar: async (_p, preguntas) => {
      reg.sumadas.push(preguntas)
      return { nuevas: preguntas.length, repetidas: 0, parecidas: 0, noAptas: {} }
    },
    // La IA simulada: cada llamada cobra `porLlamada` y da una pregunta verificada; se detiene si el lote se cortó.
    generarTema: async ({ tema, ctx }: { tema: TemaDelBanco; ctx: ContextoDelLote }) => {
      reg.generados.push(tema.temaNombre)
      const preguntas: PreguntaParaSumar[] = []
      for (let i = 0; i < (opciones.llamadasPorTema ?? 5); i++) {
        if (ctx.señal.aborted) break
        ctx.cobrar({ uso: 'generar_cuestionario', modelo: 'claude-haiku-5-5', entrada: 1000, salida: 1000, ok: true })
        if (opciones.interrumpirEnLaLlamada === i + 1) reg.interrumpir?.()
        preguntas.push(unaPregunta(reg.generados.length * 100 + i))
      }
      return { preguntas, descartadas: 0 }
    },
    precio: () => porLlamada,
    anotarUso: async (fila) => {
      reg.usos.push(fila)
    },
    log: () => {},
    alInterrumpir: (cb) => {
      reg.interrumpir = cb
      return () => {
        reg.desregistrado++
      }
    },
    rescatarLote: async (id) => {
      reg.rescates.push(id)
      return id === 5 ? 'rescatado' : id === 6 ? 'reciente' : 'no-existe'
    },
  }
  return { deps: d, reg }
}

describe('leerArgumentos', () => {
  it('lee programa, unidad, estimar, real y tope', () => {
    expect(leerArgumentos(['--programa=demoanali1', '--unidad=2', '--real', '--max-usd=1.5'])).toMatchObject({
      programa: 'demoanali1',
      unidad: 2,
      estimar: false,
      real: true,
      maxUsd: 1.5,
    })
    expect(leerArgumentos(['--programa=7', '--estimar'])).toMatchObject({ estimar: true, real: false, unidad: null, maxUsd: null })
  })
  it('sin programa falla', () => {
    expect(() => leerArgumentos(['--estimar'])).toThrow(/--programa/)
  })
  it('--real pide --max-usd (los dos a la vez) y --unidad', () => {
    expect(() => leerArgumentos(['--programa=7', '--unidad=1', '--real'])).toThrow(/--max-usd/)
    expect(() => leerArgumentos(['--programa=7', '--unidad=1', '--max-usd=1'])).not.toThrow()
    expect(() => leerArgumentos(['--programa=7', '--real', '--max-usd=1'])).toThrow(/--unidad/)
    expect(() => leerArgumentos(['--programa=7', '--unidad=1', '--real', '--max-usd=0'])).toThrow(/--max-usd/)
    expect(() => leerArgumentos(['--programa=7', '--unidad=1', '--real', '--max-usd=abc'])).toThrow(/--max-usd/)
  })
  it('--real y --estimar a la vez no se mezclan', () => {
    expect(() => leerArgumentos(['--programa=7', '--unidad=1', '--estimar', '--real', '--max-usd=1'])).toThrow(/--estimar/)
  })
})

describe('seleccionarTemas', () => {
  it('sin unidad son todos; con unidad, los de esa unidad (desde 1)', () => {
    expect(seleccionarTemas(PROGRAMA.temario, null).map((t) => t.temaNombre)).toEqual(['Tema A', 'Tema B', 'Tema C'])
    expect(seleccionarTemas(PROGRAMA.temario, 2).map((t) => t.temaNombre)).toEqual(['Tema C'])
    expect(() => seleccionarTemas(PROGRAMA.temario, 3)).toThrow(/unidad/)
  })
})

describe('sin --real y --max-usd no se construye ningún modelo (C266)', () => {
  it('--estimar no llama a modeloPara ni a la IA ni escribe', async () => {
    const { deps: d, reg } = deps()
    await ejecutar(['--programa=stg-com2-ficticio', '--estimar'], d)
    expect(d.modeloPara).not.toHaveBeenCalled()
    expect(reg.generados).toEqual([])
    expect(reg.lotes.abierto).toBeUndefined()
    expect(reg.sumadas).toEqual([])
    expect(reg.usos).toEqual([])
  })
  it('sin --real tampoco, aunque traiga --max-usd: solo estima', async () => {
    const { deps: d, reg } = deps()
    await ejecutar(['--programa=stg-com2-ficticio', '--unidad=1', '--max-usd=1'], d)
    expect(d.modeloPara).not.toHaveBeenCalled()
    expect(reg.generados).toEqual([])
  })
  it('--real sin --max-usd falla antes de tocar nada', async () => {
    const { deps: d } = deps()
    await expect(ejecutar(['--programa=stg-com2-ficticio', '--unidad=1', '--real'], d)).rejects.toThrow(/--max-usd/)
    expect(d.modeloPara).not.toHaveBeenCalled()
  })
  it('la estimación imprime los temas, el estimado y que no escribe nada', async () => {
    const lineas: string[] = []
    const { deps: d } = deps()
    d.log = (m) => lineas.push(m)
    await ejecutar(['--programa=stg-com2-ficticio', '--estimar'], d)
    const todo = lineas.join('\n')
    expect(todo).toMatch(/Tema A/)
    expect(todo).toMatch(/Tema C/)
    expect(todo).toMatch(/3 temas/)
    expect(todo).toMatch(/no escribe nada/i)
    // 3 temas x 15 = 45 -> 63 generadas -> 7 -> x1,5 = 11 generaciones
    expect(todo).toMatch(/11 generaciones/)
    expect(todo).toMatch(/Faltan 45 preguntas \(la meta son 15 por tema\)/)
  })
  it('un programa que no existe es un error claro', async () => {
    const { deps: d } = deps()
    await expect(ejecutar(['--programa=nope', '--estimar'], d)).rejects.toThrow(/programa/i)
  })
})

describe('se niega si un uso resuelve a Google (Gemini en USD 0)', () => {
  it('sale con error antes de la primera llamada y sin abrir el lote', async () => {
    const { deps: d, reg } = deps({ proveedor: 'google' })
    await expect(ejecutar(['--programa=stg-com2-ficticio', '--unidad=1', '--real', '--max-usd=1'], d)).rejects.toThrow(/Google/)
    expect(reg.generados).toEqual([])
    expect(reg.lotes.abierto).toBeUndefined()
  })
  it('mira los dos usos: generar_cuestionario y verificar_pregunta', async () => {
    const { deps: d, reg } = deps({ proveedor: 'google' })
    await ejecutar(['--programa=stg-com2-ficticio', '--unidad=1', '--real', '--max-usd=1'], d).catch(() => {})
    expect(reg.llamadasAModelo).toContain('generar_cuestionario')
    const { deps: d2 } = deps()
    d2.modeloPara = vi.fn((uso: string) => ({ proveedor: uso === 'verificar_pregunta' ? ('google' as const) : ('anthropic' as const), id: 'x' }))
    await expect(ejecutar(['--programa=stg-com2-ficticio', '--unidad=1', '--real', '--max-usd=1'], d2)).rejects.toThrow(/verificar_pregunta/)
  })
})

describe('el corte por tope (C266)', () => {
  it('con una IA que cobra 0,4 por llamada y --max-usd=1 corta en la tercera y deja el lote «cortado»', async () => {
    const { deps: d, reg } = deps({ porLlamada: 0.4, llamadasPorTema: 5 })
    const r = await ejecutar(['--programa=stg-com2-ficticio', '--unidad=1', '--real', '--max-usd=1'], d)
    expect(r?.estado).toBe('cortado')
    expect(r?.gastadoUsd).toBeGreaterThanOrEqual(1)
    expect(r?.gastadoUsd).toBeLessThan(1.4)
    expect(reg.usos).toHaveLength(3)
    // Entra lo que ya se había verificado, y no se pasa al tema siguiente.
    expect(reg.generados).toEqual(['Tema A'])
    expect(reg.sumadas.flat()).toHaveLength(3)
    expect(reg.lotes.cerrado).toMatchObject({ estado: 'cortado', preguntasNuevas: 3 })
    expect(Number(reg.lotes.cerrado?.gastadoUsd)).toBeGreaterThanOrEqual(1)
    expect(reg.lotes.abierto).toMatchObject({ programaId: 7, topeUsd: 1 })
  })
  it('con tope de sobra recorre todos los temas de la unidad y queda «terminado»', async () => {
    const { deps: d, reg } = deps({ porLlamada: 0.01, llamadasPorTema: 2 })
    const r = await ejecutar(['--programa=stg-com2-ficticio', '--unidad=1', '--real', '--max-usd=5'], d)
    expect(r?.estado).toBe('terminado')
    expect(reg.generados).toEqual(['Tema A', 'Tema B'])
    expect(reg.lotes.cerrado).toMatchObject({ estado: 'terminado', preguntasNuevas: 4 })
  })
  it('un tema que ya tiene las 15 no se genera de nuevo', async () => {
    const { deps: d, reg } = deps({ porLlamada: 0.01, llamadasPorTema: 1 })
    d.stockDeTema = async (_p, clave) => ({ activas: clave === 'tema a' ? 15 : 0, previas: [] })
    await ejecutar(['--programa=stg-com2-ficticio', '--unidad=1', '--real', '--max-usd=5'], d)
    expect(reg.generados).toEqual(['Tema B'])
  })
  it('si la generación revienta, el lote queda «fallido» y se vuelve a lanzar el error', async () => {
    const { deps: d, reg } = deps()
    d.generarTema = async () => {
      throw new Error('se cayó')
    }
    await expect(ejecutar(['--programa=stg-com2-ficticio', '--unidad=1', '--real', '--max-usd=1'], d)).rejects.toThrow(/se cayó/)
    expect(reg.lotes.cerrado).toMatchObject({ estado: 'fallido' })
  })
  it('cada llamada se anota con el cubo banco_programa y como no invitado', async () => {
    const { deps: d, reg } = deps({ porLlamada: 0.4 })
    await ejecutar(['--programa=stg-com2-ficticio', '--unidad=1', '--real', '--max-usd=1'], d)
    expect(reg.usos.length).toBeGreaterThan(0)
    for (const fila of reg.usos as Record<string, unknown>[]) {
      expect(fila).toMatchObject({ endpoint: 'banco_programa', isGuest: false })
    }
  })
})

describe('escribirUso: la fila de ai_usage_log (C268)', () => {
  it('lleva endpoint banco_programa e is_guest false', async () => {
    const llamadas: { texto: string; valores: unknown[] }[] = []
    const sql = (async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      llamadas.push({ texto: partes.join('?'), valores })
      return []
    }) as never
    await escribirUso(sql, { userId: 'stg-admin-qa', isGuest: false, endpoint: 'banco_programa', model: 'claude-haiku-5-5', status: 'ok', inputTokens: 10, outputTokens: 20, costUsd: 0.5 })
    expect(llamadas[0].texto).toMatch(/INSERT INTO ai_usage_log/)
    expect(llamadas[0].valores).toContain('banco_programa')
    expect(llamadas[0].valores).toContain(false)
    expect(llamadas[0].valores).toContain('stg-admin-qa')
  })
})

describe('la fuente del script', () => {
  const fuente = readFileSync(join(process.cwd(), 'scripts', 'armar-banco-del-programa.ts'), 'utf8')
  it('pasa por db-target y va a staging por defecto', () => {
    expect(fuente).toMatch(/resolveDbTarget/)
    expect(fuente).toMatch(/--env=staging/)
    expect(fuente).not.toMatch(/neon\(process\.env/)
  })
  it('no lleva ningún precio escrito', () => {
    expect(fuente).not.toMatch(/\b0[.,]0\d{2,}\b/)
  })
})

describe('SIGINT / SIGTERM: el lote no queda colgado en «corriendo»', () => {
  it('al interrumpir corta, cierra el lote como «cortado» con lo gastado y conserva lo verificado', async () => {
    const { deps: d, reg } = deps({ porLlamada: 0.1, llamadasPorTema: 5, interrumpirEnLaLlamada: 2 })
    const r = await ejecutar(['--programa=stg-com2-ficticio', '--unidad=1', '--real', '--max-usd=50'], d)
    expect(r?.estado).toBe('cortado')
    expect(reg.lotes.cerrado).toMatchObject({ estado: 'cortado', preguntasNuevas: 2 })
    expect(Number(reg.lotes.cerrado?.gastadoUsd)).toBeCloseTo(0.2, 6)
    // No pasa al tema siguiente.
    expect(reg.generados).toEqual(['Tema A'])
  })
  it('suelta el manejador de señales al terminar, bien o mal', async () => {
    const { deps: d, reg } = deps({ porLlamada: 0.01, llamadasPorTema: 1 })
    await ejecutar(['--programa=stg-com2-ficticio', '--unidad=1', '--real', '--max-usd=5'], d)
    expect(reg.desregistrado).toBe(1)
    const otra = deps()
    otra.deps.generarTema = async () => {
      throw new Error('se cayó')
    }
    await expect(ejecutar(['--programa=stg-com2-ficticio', '--unidad=1', '--real', '--max-usd=1'], otra.deps)).rejects.toThrow()
    expect(otra.reg.desregistrado).toBe(1)
  })
  it('la fuente engancha SIGINT y SIGTERM', () => {
    const fuente = readFileSync(join(process.cwd(), 'scripts', 'armar-banco-del-programa.ts'), 'utf8')
    expect(fuente).toMatch(/process\.on\('SIGINT'/)
    expect(fuente).toMatch(/process\.on\('SIGTERM'/)
  })
})

describe('--rescatar-lote=<id>', () => {
  it('se lee sin pedir --programa y no se mezcla con --real ni --estimar', () => {
    expect(leerArgumentos(['--rescatar-lote=5'])).toMatchObject({ rescatarLote: 5 })
    expect(() => leerArgumentos(['--rescatar-lote=0'])).toThrow(/--rescatar-lote/)
    expect(() => leerArgumentos(['--rescatar-lote=x'])).toThrow(/--rescatar-lote/)
    expect(() => leerArgumentos(['--rescatar-lote=5', '--programa=7', '--unidad=1', '--real', '--max-usd=1'])).toThrow(/--rescatar-lote/)
    expect(() => leerArgumentos(['--rescatar-lote=5', '--programa=7', '--estimar'])).toThrow(/--rescatar-lote/)
  })
  it('pasa a «fallido» un lote colgado y no llama a la IA ni abre otro lote', async () => {
    const { deps: d, reg } = deps()
    const lineas: string[] = []
    d.log = (m) => lineas.push(m)
    await ejecutar(['--rescatar-lote=5'], d)
    expect(reg.rescates).toEqual([5])
    expect(d.modeloPara).not.toHaveBeenCalled()
    expect(reg.lotes.abierto).toBeUndefined()
    expect(lineas.join('\n')).toMatch(/fallido/)
  })
  it('un lote de menos de 15 minutos o inexistente no se rescata, y lo dice', async () => {
    expect(MINUTOS_PARA_RESCATAR_UN_LOTE).toBe(15)
    const { deps: d } = deps()
    await expect(ejecutar(['--rescatar-lote=6'], d)).rejects.toThrow(/15 minutos/)
    await expect(ejecutar(['--rescatar-lote=99'], d)).rejects.toThrow(/no existe|no está/i)
  })
  it('la fuente solo rescata lotes «corriendo» de más de 15 minutos', () => {
    const fuente = readFileSync(join(process.cwd(), 'scripts', 'armar-banco-del-programa.ts'), 'utf8')
    expect(fuente).toMatch(/estado = 'corriendo'/)
    expect(fuente).toMatch(/MINUTOS_PARA_RESCATAR_UN_LOTE/)
  })
})

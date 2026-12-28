/**
 * L12.3 (F8) · La parte pura de la medición de calidad del banco del programa: muestra estratificada con semilla,
 * presupuesto, intervalo de Wilson, lo que se le pide al juez y cómo se lee su veredicto. Sin base y sin IA.
 * La corre `scripts/medir-banco-del-programa.ts`.
 */
import { z } from 'zod'

export const TIPOS_DE_LA_MUESTRA = ['multiple_choice', 'true_false', 'short_answer', 'numeric'] as const
export type TipoDeLaMuestra = (typeof TIPOS_DE_LA_MUESTRA)[number]

/** `total`: se reparte en partes iguales entre los tipos. `porTipo`: tantas de cada uno. */
export type Cuantas = { total: number } | { porTipo: number }

export function repartirPorTipo(disponibles: Record<string, number>, cuantas: Cuantas): Record<TipoDeLaMuestra, number> {
  const reparto = { multiple_choice: 0, true_false: 0, short_answer: 0, numeric: 0 } as Record<TipoDeLaMuestra, number>
  const hay = (t: TipoDeLaMuestra) => disponibles[t] ?? 0
  if ('porTipo' in cuantas) {
    for (const t of TIPOS_DE_LA_MUESTRA) reparto[t] = Math.min(cuantas.porTipo, hay(t))
    return reparto
  }
  // De a una por vuelta: lo que a un tipo le falta queda para los otros.
  let quedan = cuantas.total
  let avanzo = true
  while (quedan > 0 && avanzo) {
    avanzo = false
    for (const t of TIPOS_DE_LA_MUESTRA) {
      if (quedan > 0 && reparto[t] < hay(t)) {
        reparto[t]++
        quedan--
        avanzo = true
      }
    }
  }
  return reparto
}

/** Generador con semilla (FNV-1a para la semilla y mulberry32). No es para nada de seguridad. */
function azarConSemilla(semilla: string): () => number {
  let a = 2166136261
  for (let i = 0; i < semilla.length; i++) a = Math.imul(a ^ semilla.charCodeAt(i), 16777619)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * La muestra, en orden intercalado por tipo (si el tope corta antes del final, lo medido queda parejo). No depende del orden en
 * que vengan las filas: se ordenan por id antes de sortear.
 */
export function muestraEstratificada<T extends { id: number; tipo: string }>(filas: T[], cuantas: Cuantas, semilla: string): T[] {
  const azar = azarConSemilla(semilla)
  const disponibles: Record<string, number> = {}
  for (const f of filas) disponibles[f.tipo] = (disponibles[f.tipo] ?? 0) + 1
  const reparto = repartirPorTipo(disponibles, cuantas)
  const elegidas = TIPOS_DE_LA_MUESTRA.map((tipo) => {
    const grupo = filas.filter((f) => f.tipo === tipo).sort((a, b) => a.id - b.id)
    for (let i = grupo.length - 1; i > 0; i--) {
      const j = Math.floor(azar() * (i + 1))
      ;[grupo[i], grupo[j]] = [grupo[j], grupo[i]]
    }
    return grupo.slice(0, reparto[tipo])
  })
  const salida: T[] = []
  for (let i = 0; elegidas.some((g) => i < g.length); i++) for (const g of elegidas) if (i < g.length) salida.push(g[i])
  return salida
}

// ─── Presupuesto ─────────────────────────────────────────────────────────────

export type Precio = (modelo: string, entrada: number, salida: number) => number

/** Lo más que puede costar una llamada: un token por byte de entrada, lo que suma el esquema, y la salida máxima entera. */
export function peorCasoUsd(p: { modelo: string; texto: string; maxSalida: number; extraEntrada: number }, precio: Precio): number {
  return precio(p.modelo, new TextEncoder().encode(p.texto).length + p.extraEntrada, p.maxSalida)
}

export const cabeEnElTope = (gastado: number, proxima: number, tope: number) => gastado + proxima <= tope

// ─── Cuentas ─────────────────────────────────────────────────────────────────

/** Intervalo de Wilson al 95 %, en porcentaje. */
export function wilson(exitos: number, n: number): [number, number] {
  if (!n) return [0, 100]
  const z = 1.959964
  const p = exitos / n
  const d = 1 + (z * z) / n
  const centro = (p + (z * z) / (2 * n)) / d
  const medio = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d
  return [Math.max(0, 100 * (centro - medio)), Math.min(100, 100 * (centro + medio))]
}

/** C359 · Las metas (en %) y los mínimos para leer el resultado. Escritas antes de medir: se cambian solo antes de correr. */
export const META_DE_CLAVE = 2
export const META_DE_CONSIGNA = 5
export const MINIMO_JUZGADAS = 15
export const MAXIMO_SIN_JUZGAR = 0.25

export type Lectura = 'mal' | 'mirar' | 'sin señal' | 'sin datos'

export interface LecturaDeTipo {
  tipo: string
  clave: Lectura
  consigna: Lectura
}

/** C359 · Los cuatro tipos (el que no tuvo ningún intento, «sin datos») y la total. «mal» solo si hasta el piso del intervalo pasa la meta. Dice, no retira nada (C361). */
export function lecturaDeLaMuestra(resumen: ResumenDeTipo[]): LecturaDeTipo[] {
  return [...TIPOS_DE_LA_MUESTRA, 'total'].map((tipo) => {
    const r = resumen.find((x) => x.tipo === tipo) ?? { tipo, n: 0, sinJuzgar: 0, clave: 0, consigna: 0 }
    const leer = (errores: number, meta: number): Lectura => {
      if (r.n < MINIMO_JUZGADAS || r.sinJuzgar / (r.n + r.sinJuzgar) > MAXIMO_SIN_JUZGAR) return 'sin datos'
      if (errores === 0) return 'sin señal'
      return wilson(errores, r.n)[0] > meta ? 'mal' : 'mirar'
    }
    return { tipo: r.tipo, clave: leer(r.clave, META_DE_CLAVE), consigna: leer(r.consigna, META_DE_CONSIGNA) }
  })
}

export interface ResumenDeTipo {
  tipo: string
  n: number
  sinJuzgar: number
  clave: number
  consigna: number
  /** C360 · Cortas cuyo único defecto es «más de una correcta»: la corrección con IA las cubre, no suman en `consigna`. */
  aceptadasIncompletas: number
}

export interface VeredictoParaContar {
  errorDeClave: boolean
  errorDeConsigna: boolean
  masDeUnaCorrecta?: boolean
  faltaInformacion?: boolean
  ambigua?: boolean
}

export function soloAceptadasIncompletas(tipo: string, v: VeredictoParaContar): boolean {
  return tipo === 'short_answer' && !!v.masDeUnaCorrecta && !v.errorDeClave && !v.faltaInformacion && !v.ambigua
}

/** Una fila por tipo presente y la fila `total`. Las que no tienen veredicto no entran en el denominador. */
export function agregarPorTipo(resultados: { tipo: string; veredicto: VeredictoParaContar | null }[]): ResumenDeTipo[] {
  const resumir = (tipo: string, rs: typeof resultados): ResumenDeTipo => ({
    tipo,
    n: rs.filter((r) => r.veredicto).length,
    sinJuzgar: rs.filter((r) => !r.veredicto).length,
    clave: rs.filter((r) => r.veredicto?.errorDeClave).length,
    consigna: rs.filter((r) => r.veredicto?.errorDeConsigna && !soloAceptadasIncompletas(r.tipo, r.veredicto)).length,
    aceptadasIncompletas: rs.filter((r) => r.veredicto && soloAceptadasIncompletas(r.tipo, r.veredicto)).length,
  })
  const tipos = TIPOS_DE_LA_MUESTRA.filter((t) => resultados.some((r) => r.tipo === t))
  return [...tipos.map((t) => resumir(t, resultados.filter((r) => r.tipo === t))), resumir('total', resultados)]
}

/** La tasa (en %) pesando cada tipo por cuántas preguntas tiene en el banco: la muestra toma partes iguales, el banco no. */
export function tasaPonderada(resumen: ResumenDeTipo[], enElBanco: Record<string, number>, cual: 'clave' | 'consigna'): number | null {
  let peso = 0
  let suma = 0
  for (const r of resumen) {
    if (r.tipo === 'total' || r.n === 0) continue
    const w = enElBanco[r.tipo] ?? 0
    peso += w
    suma += (w * r[cual]) / r.n
  }
  return peso ? (100 * suma) / peso : null
}

// ─── El juez ─────────────────────────────────────────────────────────────────

export const SISTEMA_DEL_JUEZ_DEL_BANCO =
  'Sos un revisor experto que controla un banco de preguntas de estudio. Primero resolvé la pregunta vos, de cero y con todas las cuentas, ' +
  'y escribí tu resultado en "respuesta_propia"; recién después compará con la clave. ' +
  'Si trae "grafico", el alumno ve dibujadas las curvas de esas expresiones en ese dominio, con esos puntos marcados: usalo como parte de la consigna. ' +
  'clave_correcta = false sólo si la respuesta marcada como correcta no lo es (en respuesta corta: si las respuestas aceptadas no son correctas). ' +
  'mas_de_una_correcta = true si otra opción, o una respuesta sustancialmente distinta de las aceptadas, también sería correcta. ' +
  'falta_informacion = true si la consigna pide o menciona algo que no está (un texto, un gráfico, un dato, un caso). ' +
  'ambigua = true si admite otra lectura razonable que cambia la respuesta. ' +
  'Marcá un defecto sólo si estás seguro. En "motivo", una línea corta con el defecto (vacía si no hay ninguno), sin copiar el enunciado.'

export const esquemaDelVeredicto = z.object({
  respuesta_propia: z.string().describe('Tu respuesta, resuelta antes de mirar la clave'),
  clave_correcta: z.boolean(),
  mas_de_una_correcta: z.boolean(),
  falta_informacion: z.boolean(),
  ambigua: z.boolean(),
  motivo: z.string().describe('Una línea; vacía si no hay defectos'),
})

export interface Veredicto {
  errorDeClave: boolean
  errorDeConsigna: boolean
  masDeUnaCorrecta: boolean
  faltaInformacion: boolean
  ambigua: boolean
  motivo: string
  respuestaDelJuez: string
}

/** `null` si lo que volvió no tiene la forma pedida: esa pregunta queda sin juzgar. */
export function parsearVeredicto(objeto: unknown): Veredicto | null {
  const r = esquemaDelVeredicto.safeParse(objeto)
  if (!r.success) return null
  const v = r.data
  return {
    errorDeClave: !v.clave_correcta,
    errorDeConsigna: v.mas_de_una_correcta || v.falta_informacion || v.ambigua,
    masDeUnaCorrecta: v.mas_de_una_correcta,
    faltaInformacion: v.falta_informacion,
    ambigua: v.ambigua,
    motivo: v.motivo.replace(/\s+/g, ' ').trim(),
    respuestaDelJuez: v.respuesta_propia,
  }
}

const LETRAS = 'ABCDEFGHIJ'

/** Lo que ve el juez de una pregunta: el enunciado, las opciones y la clave. La explicación no, para que no lo arrastre. */
export function itemParaElJuez(tipo: string, q: Record<string, unknown>): Record<string, unknown> {
  // El gráfico es parte de la consigna: en funciones se responde mirando la curva.
  const base = { tipo, enunciado: String(q.question ?? ''), ...(q.grafico ? { grafico: q.grafico } : {}) }
  if (tipo === 'multiple_choice') {
    const ops = Array.isArray(q.options) ? q.options.map(String) : []
    const i = typeof q.correctAnswer === 'number' ? q.correctAnswer : -1
    return { ...base, opciones: ops.map((o, k) => `${LETRAS[k]}) ${o}`), clave: i >= 0 ? `${LETRAS[i]}) ${ops[i]}` : '?' }
  }
  if (tipo === 'true_false') return { ...base, clave: q.correctAnswer === true ? 'Verdadero' : 'Falso' }
  if (tipo === 'short_answer') return { ...base, respuestas_aceptadas: q.acceptedAnswers }
  return {
    ...base,
    clave: String(q.correctAnswer),
    ...(Number(q.tolerance) > 0 ? { tolerancia: q.tolerance } : {}),
    ...(q.forma ? { forma_de_responder: q.forma } : {}),
    ...(q.fraccion ? { fraccion: q.fraccion } : {}),
    ...(q.exigeIrreducible ? { exige_fraccion_irreducible: true } : {}),
  }
}

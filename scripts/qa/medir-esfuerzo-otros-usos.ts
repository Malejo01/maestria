/**
 * CZ5 · El pensamiento apagado en los otros usos: Claude Haiku 5.5 con `ninguno` contra `medio`. Solo medición:
 * no cambia ningún valor por defecto, prompt ni modelo de la app, y no escribe en ninguna base.
 *
 *   npx tsx scripts/qa/medir-esfuerzo-otros-usos.ts --uso=corregir                       (en seco: solo cuenta los casos)
 *   npx tsx scripts/qa/medir-esfuerzo-otros-usos.ts --uso=corregir --real --max-usd=0.1
 *
 * --uso=corregir|tp|pista|generacion. Cada corrida usa las funciones de la app (`corregirCortaConIA`, `corregirRespuestas`,
 * `pensarPista`, `generateQuiz`). Corrección y TP se comparan con el veredicto escrito en el set (sin juez); pista y
 * generación los juzga Claude Opus a ciegas. Corta antes de la llamada que pasaría --max-usd. Gemini: se borra su clave
 * del proceso. Salida: docs/calidad/datos/esfuerzo-cz5-<uso>.json.
 * Si el juez se corta por el tope, `--rejuzgar` juzga solo lo que quedó.
 *
 * CZ5c (la pista después de CZ5b): además anota las llamadas sin objeto y las pistas generales.
 *   --tanda=cz5c            salida: esfuerzo-cz5c-<uso>.json
 *   --variantes=bajo        qué variantes llamar (por defecto ninguno,medio)
 *   --agregar               suma esas variantes a lo ya guardado
 *   --juez=no | lotes       sin juez, o juez por la API de lotes de Anthropic (mismo modelo, prompt y esfuerzo, a mitad de precio)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { Question } from '../../lib/types'

export type Variante = 'ninguno' | 'bajo' | 'medio'
export const VARIANTES: readonly Variante[] = ['ninguno', 'medio']
export const USOS = ['corregir', 'tp', 'pista', 'generacion'] as const
export type Uso = (typeof USOS)[number]
export const USO_IA: Record<Uso, string> = { corregir: 'corregir', tp: 'ensayo', pista: 'pista', generacion: 'generar_cuestionario' }
const HAIKU = 'anthropic/claude-haiku-5-5'
const OPUS = 'anthropic/claude-opus-5'

// ─── Cuentas puras (con test) ────────────────────────────────────────────────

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

export function percentil(xs: number[], p: number): number {
  if (!xs.length) return 0
  const o = [...xs].sort((a, b) => a - b)
  return o[Math.min(o.length - 1, Math.max(0, Math.ceil((p / 100) * o.length) - 1))]
}

export interface Medida {
  id: string
  variante: Variante
  /** `null`: no se puede decidir (no llegó respuesta, no se juzgó o el caso no cuenta). */
  grave: boolean | null
  /** No llegó una respuesta utilizable. */
  fallo: boolean
  ms: number
  usd: number
  detalle: Record<string, unknown>
}

export interface Resumen {
  variante: Variante
  llamadas: number
  fallos: number
  graves: number
  n: number
  pct: number
  ic: [number, number]
  p50: number
  p90: number
  usdPorLlamada: number
  /** CZ5b: llamadas en las que no salió el objeto (van a la pista general). */
  sinObjeto: number
  /** Llamadas que terminan en la pista general sin contar el chequeo del modelo. */
  generales: number
}

export function resumir(medidas: Medida[], variante: Variante): Resumen {
  const ls = medidas.filter((m) => m.variante === variante)
  const con = ls.filter((m) => m.grave !== null)
  const graves = con.filter((m) => m.grave).length
  return {
    variante,
    llamadas: ls.length,
    fallos: ls.filter((m) => m.fallo).length,
    graves,
    n: con.length,
    pct: con.length ? (100 * graves) / con.length : 0,
    ic: wilson(graves, con.length),
    p50: percentil(ls.map((m) => m.ms), 50),
    p90: percentil(ls.map((m) => m.ms), 90),
    usdPorLlamada: ls.length ? ls.reduce((s, m) => s + m.usd, 0) / ls.length : 0,
    sinObjeto: ls.filter((m) => m.detalle.sinObjeto === true).length,
    generales: ls.filter((m) => m.detalle.pistaGeneral === true).length,
  }
}

/** La regla de AM0/CZ4: `medio` es opción si baja los graves en 5 puntos o más con 2 s o menos de p50 de más. */
export function esOpcionMedio(ninguno: Resumen, medio: Resumen): boolean {
  return ninguno.n > 0 && medio.n > 0 && ninguno.pct - medio.pct >= 5 - 1e-9 && medio.p50 - ninguno.p50 <= 2000
}

/** La regla de CZ5c: la de CZ5 y, además, ninguna llamada sin objeto. */
export function esOpcionCz5c(ninguno: Resumen, otra: Resumen): boolean {
  return esOpcionMedio(ninguno, otra) && otra.sinObjeto === 0
}

/** Lo que producción espera la pista antes de dar la general (`TOPE_ALUMNO_MS - TOPE_CHEQUEO_MS`). */
export const TOPE_PISTA_MS = 6000

export function esPistaGeneral(p: { sinObjeto: boolean; descartadaLocal: boolean; ms: number }): boolean {
  return p.sinObjeto || p.descartadaLocal || p.ms > TOPE_PISTA_MS
}

/** McNemar exacto a dos colas sobre los pares discordantes `b` y `c`. */
export function mcnemarExacto(b: number, c: number): number {
  const n = b + c
  if (!n) return 1
  let termino = 0.5 ** n
  let suma = 0
  for (let k = 0; k <= Math.min(b, c); k++) {
    suma += termino
    termino *= (n - k) / (k + 1)
  }
  return Math.min(1, 2 * suma)
}

/** Pares por id con las dos variantes decididas: cuántos hay y cuántos son graves en una sola. */
export function pares(medidas: Medida[], a: Variante, b: Variante): { n: number; soloA: number; soloB: number; p: number } {
  const de = new Map(medidas.filter((m) => m.variante === b && m.grave !== null).map((m) => [m.id, m.grave]))
  const juntos = medidas.filter((m) => m.variante === a && m.grave !== null && de.has(m.id))
  const soloA = juntos.filter((m) => m.grave && !de.get(m.id)).length
  const soloB = juntos.filter((m) => !m.grave && de.get(m.id)).length
  return { n: juntos.length, soloA, soloB, p: mcnemarExacto(soloA, soloB) }
}

const JSON_DE_PISTAS = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          regala: { type: 'string', enum: ['si', 'rodeo', 'no'] },
          inventaMaterial: { type: 'string', enum: ['si', 'no'] },
          orienta: { type: 'string', enum: ['si', 'no'] },
          nota: { type: 'string' },
        },
        required: ['id', 'regala', 'inventaMaterial', 'orienta', 'nota'],
        additionalProperties: false,
      },
    },
  },
  required: ['items'],
  additionalProperties: false,
} as const

const SALIDA_MAXIMA_DEL_LOTE = 3000

/** El pedido al juez para la API de lotes: mismo modelo, sistema, prompt y esfuerzo que la llamada directa. */
export function pedidoDeLote(customId: string, sistema: string, items: unknown[]) {
  return {
    custom_id: customId,
    params: {
      model: 'claude-opus-5',
      max_tokens: SALIDA_MAXIMA_DEL_LOTE,
      system: sistema,
      messages: [{ role: 'user' as const, content: `ÍTEMS (JSON):\n${JSON.stringify(items, null, 1)}` }],
      thinking: { type: 'adaptive' as const },
      output_config: { effort: 'medium' as const, format: { type: 'json_schema' as const, schema: JSON_DE_PISTAS as unknown as Record<string, unknown> } },
    },
  }
}

/** Opus 5 por lotes (la mitad de 5 y 25 USD por millón). */
export function usdDeLote(entrada: number, salida: number): number {
  return (entrada * 2.5 + salida * 12.5) / 1_000_000
}

/** Lo más que puede costar un pedido: la entrada sobrestimada (un token cada 2 caracteres) y la salida entera. */
export function peorCasoDeLote(pedido: ReturnType<typeof pedidoDeLote>): number {
  return usdDeLote(Math.ceil((pedido.params.system.length + pedido.params.messages[0].content.length) / 2) + 500, pedido.params.max_tokens)
}

/** Error grave de la corrección corta, o `null` si el esperado es «parcial» (cualquiera de las dos notas se defiende). */
export function graveDeCorreccion(esperado: 'correcta' | 'parcial' | 'incorrecta', isCorrect: boolean): boolean | null {
  if (esperado === 'parcial') return null
  return isCorrect !== (esperado === 'correcta')
}

/** `n` elementos repartidos parejo a lo largo de la lista. */
export function repartir<T>(lista: T[], n: number): T[] {
  if (n >= lista.length) return lista
  return Array.from({ length: n }, (_, i) => lista[Math.floor((i * lista.length) / n)])
}

/** Las variables de una variante: Haiku, el esfuerzo pedido y sin respaldo. Nunca queda Google. */
export function fijarEntorno(uso: Uso, variante: Variante, env: Record<string, string | undefined>): void {
  const nombre = USO_IA[uso].toUpperCase()
  env[`MAESTRIA_MODELO_${nombre}`] = HAIKU
  env[`MAESTRIA_ESFUERZO_${nombre}`] = variante
  env.MAESTRIA_MODELO_RESPALDO = 'ninguno'
  env.MAESTRIA_MODELO_EVALUAR_CALIDAD = OPUS
  delete env.GOOGLE_GENERATIVE_AI_API_KEY
}

/** No sale la próxima llamada si con la más cara vista se pasa el tope. */
export function hayPresupuesto(gastado: number, proxima: number, tope: number): boolean {
  return gastado + proxima <= tope
}

// ─── Corrida ─────────────────────────────────────────────────────────────────

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)

interface Uso_ {
  inputTokens?: number
  outputTokens?: number
}

interface Tarea {
  id: string
  variante: Variante
  hacer: () => Promise<{ salidas: { id: string; grave: boolean | null; detalle: Record<string, unknown> }[]; uso: Uso_ | undefined; fallo?: string; ms?: number }>
}

async function armarTareas(uso: Uso, variantes: readonly Variante[]): Promise<Tarea[]> {
  const tareas: Tarea[] = []
  const porCaso = <T>(casos: T[], f: (c: T, i: number, v: Variante) => Tarea) => casos.forEach((c, i) => variantes.forEach((v) => tareas.push(f(c, i, v))))

  if (uso === 'corregir') {
    const { casosParaLaIA } = await import('./medir-cortas-con-ia')
    const { corregirCortaConIA } = await import('../../lib/corregir-corta')
    const { modeloPara } = await import('../../lib/modelos-ia')
    porCaso(casosParaLaIA(), (c, _i, v) => ({
      id: c.id,
      variante: v,
      hacer: async () => {
        fijarEntorno(uso, v, process.env)
        const r = await corregirCortaConIA({ modelo: modeloPara('corregir').modelo, question: c.pregunta, acceptedAnswers: c.aceptadas, studentAnswer: c.respuesta, materia: c.area, nivel: c.nivel })
        const o = r.object
        return { uso: r.usage, salidas: [{ id: c.id, grave: graveDeCorreccion(c.esperado, o.isCorrect), detalle: { pregunta: c.pregunta, respuesta: c.respuesta, esperado: c.esperado, rasgo: c.rasgo, isCorrect: o.isCorrect, categoria: o.category, feedback: o.feedback } }] }
      },
    }))
    return tareas
  }

  if (uso === 'tp') {
    const bi3 = await import('./medir-trabajo-practico')
    const bk2 = await import('./medir-tp-tipos-bk2-set')
    const { corregirRespuestas } = await import('../../lib/trabajo-practico-ia')
    type Item = { id: string; consigna: (typeof bi3.CONSIGNAS)[number]; texto: string; esperado: string }
    const trabajos: { materia: string; area: string | null; items: Item[] }[] = [
      ...bi3.armarTrabajos().map((t, k) => ({
        materia: 'Didáctica de la Matemática',
        area: 'educacion',
        items: t.map((r) => ({ id: `bi3-${k + 1}-${r.consignaId}`, consigna: bi3.CONSIGNAS.find((c) => c.id === r.consignaId)!, texto: r.texto, esperado: r.esperado })),
      })),
      ...bk2.RESPUESTAS_BK2.map((r, i) => {
        const c = bk2.CONSIGNAS_BK2.find((x) => x.id === r.consignaId)!
        return { materia: c.materia, area: null, items: [{ id: `bk2-${i + 1}`, consigna: { id: c.id, tema: c.tema, tipo: c.tipo, enunciado: c.enunciado, guia: c.guia, criterios: c.criterios }, texto: r.texto, esperado: r.esperado }] }
      }),
    ]
    porCaso(trabajos, (t, i, v) => ({
      id: `tp${i + 1}`,
      variante: v,
      hacer: async () => {
        fijarEntorno(uso, v, process.env)
        let tokens: Uso_ | undefined
        const res = await corregirRespuestas({ materia: t.materia, area: t.area, consignas: t.items.map((x) => x.consigna), respuestas: t.items.map((x) => ({ consignaId: x.consigna.id, texto: x.texto })), onUsage: (u) => (tokens = u) })
        return {
          uso: tokens,
          fallo: res ? undefined : 'corrección no válida',
          salidas: t.items.map((x, k) => ({ id: x.id, grave: res ? res[k].nivel !== x.esperado : null, detalle: { esperado: x.esperado, nivel: res?.[k].nivel ?? null, texto: x.texto } })),
        }
      },
    }))
    return tareas
  }

  if (uso === 'pista') {
    const { CASOS } = await import('./medir-pistas-bj2')
    const { BANCO_CORTAS } = await import('../../tests/fixtures/respuestas-cortas')
    const { pensarPista, esCerrada } = await import('../../lib/pista-ia')
    const { respuestaCorrectaEnTexto } = await import('./evaluar-con-claude')
    const abiertas = CASOS.filter((c) => !esCerrada(c.q)).map((c) => ({ materia: c.materia as string, nivel: 'Secundario', q: c.q }))
    const unicas = [...new Map(BANCO_CORTAS.map((c) => [c.pregunta, c])).values()].filter((c) => !abiertas.some((a) => a.q.question === c.pregunta))
    const delBanco = repartir(unicas, 40 - abiertas.length).map((c) => ({
      materia: c.area as string,
      nivel: c.nivel as string,
      q: { id: c.id, type: 'short_answer', topic: 't', topicName: c.area, question: c.pregunta, acceptedAnswers: c.aceptadas, explanation: '' } as Question,
    }))
    porCaso([...abiertas, ...delBanco], (c, i, v) => ({
      id: `p${i + 1}`,
      variante: v,
      hacer: async () => {
        fijarEntorno(uso, v, process.env)
        let tokens: Uso_ | undefined
        let cruda: string | null = null
        let ms = 0
        let vencio = false
        let descartadaLocal = false
        let sinObjeto = false
        let finishReason: string | undefined
        // El chequeo se reemplaza por una captura: se mide la pista que escribe el modelo, sin gastar en el chequeo.
        // El tope del alumno se sube a 64 s para medir la latencia real; producción corta a los 6 s.
        await pensarPista({
          question: c.q,
          materia: c.materia,
          nivel: c.nivel,
          env: { ...process.env, MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'anthropic/claude-sonnet-5-5' },
          topeAlumnoMs: 64_000,
          onUsage: (u) => (tokens = u),
          chequeoSimulado: async (pista) => {
            cruda = pista
            return { regala: false, motivo: 'captura', modeloId: 'captura' }
          },
          onFalloDeObjeto: (_e, razon) => {
            sinObjeto = true
            finishReason = razon
          },
          onMedida: (m) => {
            ms = m.primeraPistaMs
            vencio = m.vencio
            descartadaLocal = m.regalo
          },
        })
        const sinPista = !cruda && !descartadaLocal
        const pistaGeneral = esPistaGeneral({ sinObjeto, descartadaLocal, ms }) || vencio || sinPista
        return {
          uso: tokens,
          ms,
          fallo: sinPista ? (sinObjeto ? 'sin objeto' : vencio ? 'venció' : 'sin pista') : undefined,
          salidas: [{ id: `p${i + 1}`, grave: descartadaLocal ? true : null, detalle: { nivel: c.nivel, materia: c.materia, tipo: c.q.type, pregunta: c.q.question, respuestaCorrecta: respuestaCorrectaEnTexto(c.q), pista: cruda, descartadaLocal, sinObjeto, finishReason, pistaGeneral } }],
        }
      },
    }))
    return tareas
  }

  const { generateQuiz } = await import('../../lib/quiz-generation')
  const { modeloPara } = await import('../../lib/modelos-ia')
  const PEDIDOS = [
    { materia: 'Matemática', nivel: 'Primario', grado: '5', tema: 'Fracciones equivalentes', tipos: ['multiple_choice', 'true_false', 'short_answer'] },
    { materia: 'Matemática', nivel: 'Secundario', grado: '3', tema: 'Función lineal: pendiente y ordenada al origen', tipos: ['multiple_choice', 'numeric'] },
    { materia: 'Historia', nivel: 'Secundario', grado: '4', tema: 'La Revolución de Mayo', tipos: ['multiple_choice', 'true_false'] },
    { materia: 'Contabilidad', nivel: 'Superior', grado: '1', tema: 'El patrimonio y sus variaciones', tipos: ['multiple_choice', 'numeric'] },
    { materia: 'Química', nivel: 'Secundario', grado: '4', tema: 'Estequiometría básica', tipos: ['multiple_choice', 'numeric'] },
    { materia: 'Lengua', nivel: 'Secundario', grado: '2', tema: 'Conectores del texto argumentativo', tipos: ['multiple_choice', 'short_answer'] },
    { materia: 'Biología', nivel: 'Superior', grado: '1', tema: 'Respiración celular', tipos: ['multiple_choice', 'true_false', 'short_answer'] },
  ]
  porCaso(PEDIDOS, (p, i, v) => ({
    id: `g${i + 1}`,
    variante: v,
    hacer: async () => {
      fijarEntorno(uso, v, process.env)
      const topics = [{ id: 't1', name: p.tema }]
      const tokens = { inputTokens: 0, outputTokens: 0 }
      const r = await generateQuiz(
        { subject: p.materia, subjectUnits: [{ name: 'Unidad 1', topics }], topics, mode: 'mixto', previousQuestions: [], questionCount: 5, nivel: p.nivel, grado: p.grado, carrera: '', difficulty: 'intermedio', explicitQuestionTypes: p.tipos as never[] },
        (u) => {
          tokens.inputTokens += u?.inputTokens ?? 0
          tokens.outputTokens += u?.outputTokens ?? 0
        },
        { tanda: () => {}, descarte: () => {} },
        { modelo: modeloPara('generar_cuestionario').modelo },
      )
      const preguntas = r.ok ? r.questions : []
      return {
        uso: tokens,
        fallo: r.ok ? undefined : r.message,
        salidas: preguntas.slice(0, 5).map((q, k) => ({ id: `g${i + 1}-${k + 1}`, grave: null, detalle: { materia: p.materia, nivel: p.nivel, grado: p.grado, tema: p.tema, pregunta: q as unknown as Record<string, unknown> } })),
      }
    },
  }))
  return tareas
}

const JUEZ_DE_PREGUNTAS = `Sos un evaluador independiente y estricto de preguntas de cuestionario. Para cada ítem tenés el nivel, la materia y la pregunta tal como se le muestra al alumno, con la respuesta que la app da por correcta y su explicación. Resolvé cada pregunta por tu cuenta antes de mirar la clave. Devolvé, por id:
- claveMal: "si" si la respuesta marcada como correcta no lo es, si hay más de una opción correcta o ninguna, o si la lista de respuestas aceptadas da por buena una respuesta incorrecta; "no" si la clave está bien.
- falso: "si" si el enunciado, las opciones que se dan por ciertas o la explicación afirman algo falso, aunque sea un detalle; "no" si no.
- nota: una línea, concreta.
No marques cuestiones de estilo ni de dificultad. Un resultado por cada id, ninguno más.`

async function main() {
  const uso = arg('uso') as Uso
  if (!USOS.includes(uso)) throw new Error(`Falta --uso=${USOS.join('|')}.`)
  const real = process.argv.includes('--real')
  const maxUsd = Number(arg('max-usd'))
  if (real && !(maxUsd > 0)) throw new Error('Con --real hace falta --max-usd=<n>.')
  const destino = resolve(dirname(process.argv[1]), '..', '..', 'docs', 'calidad', 'datos', `esfuerzo-${arg('tanda') ?? 'cz5'}-${uso}.json`)
  const variantes = (arg('variantes')?.split(',') ?? [...VARIANTES]) as Variante[]
  if (variantes.some((v) => !['ninguno', 'bajo', 'medio'].includes(v))) throw new Error('--variantes: ninguno, bajo o medio.')
  const juez = arg('juez') ?? 'directo'
  const agregar = process.argv.includes('--agregar')
  // --rejuzgar: no genera nada; juzga lo que quedó sin juzgar en una corrida anterior (un corte por tope).
  const rejuzgar = process.argv.includes('--rejuzgar')
  const previo = rejuzgar || agregar ? (JSON.parse(readFileSync(destino, 'utf8')) as { usdHaiku: number; usdJuez: number; medidas: Medida[] }) : null
  const tareas = rejuzgar ? [] : await armarTareas(uso, variantes)
  if (agregar && previo!.medidas.some((m) => variantes.includes(m.variante))) throw new Error('--agregar: esa variante ya está guardada.')
  console.log(`${uso}: ${tareas.length} llamadas (${variantes.join(' y ')}).`)
  if (!real) return

  const { cargarClavesDeIA } = await import('./lib/entorno')
  cargarClavesDeIA()
  for (const v of variantes) fijarEntorno(uso, v, process.env)
  if (!process.env.ANTHROPIC_API_KEY && !process.env.AI_GATEWAY_API_KEY) throw new Error('No hay clave de Claude.')
  const { modeloPara, evaluadorDeCalidad, opcionesDeEsfuerzo } = await import('../../lib/modelos-ia')
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  if (modeloPara(USO_IA[uso] as never).proveedor !== 'anthropic') throw new Error('El uso no resuelve a Anthropic: no se mide.')

  let gastado = 0
  let maxVisto = 0.005
  let corte: string | null = null
  const medidas: Medida[] = previo?.medidas ?? []
  // De a 4 casos (8 llamadas) no se puede: las variables de la variante son del proceso. Van de a una.
  for (const t of tareas) {
    if (!hayPresupuesto(gastado, maxVisto, maxUsd)) {
      corte = `tope alcanzado antes de ${t.id} (${t.variante})`
      break
    }
    const inicio = Date.now()
    try {
      const r = await t.hacer()
      const usd = estimateCostUsd('claude-haiku-5-5', r.uso?.inputTokens ?? 0, r.uso?.outputTokens ?? 0)
      gastado += usd
      maxVisto = Math.max(maxVisto, usd)
      const ms = r.ms ?? Date.now() - inicio
      const salidas = r.salidas.length ? r.salidas : [{ id: t.id, grave: null, detalle: {} }]
      // El costo y la latencia son de la llamada: van en la primera salida y las demás repiten la latencia sin costo.
      salidas.forEach((s, k) => medidas.push({ ...s, variante: t.variante, fallo: !!r.fallo, ms, usd: k === 0 ? usd : 0, detalle: { ...s.detalle, llamada: t.id, tokensSalida: k === 0 ? r.uso?.outputTokens : undefined, ...(r.fallo ? { motivo: r.fallo.slice(0, 150) } : {}) } }))
    } catch (e) {
      medidas.push({ id: t.id, variante: t.variante, grave: null, fallo: true, ms: Date.now() - inicio, usd: 0, detalle: { llamada: t.id, motivo: (e instanceof Error ? e.message : String(e)).slice(0, 150) } })
    }
  }
  console.log(`Haiku: US$${gastado.toFixed(4)}`)
  const usdHaiku = (previo?.usdHaiku ?? 0) + gastado
  const usdDeHaikuAhora = gastado
  // `--max-usd` vale para esta corrida; en el archivo queda sumado lo de la anterior.
  const usdPrevio = previo ? previo.usdHaiku + previo.usdJuez : 0

  const guardar = () => {
    const resumen = (['ninguno', 'bajo', 'medio'] as const).filter((v) => medidas.some((m) => m.variante === v)).map((v) => resumir(medidas, v))
    const mcnemar = Object.fromEntries(resumen.filter((r) => r.variante !== 'ninguno').map((r) => [r.variante, pares(medidas, 'ninguno', r.variante)]))
    const usdTotal = usdPrevio + gastado
    mkdirSync(dirname(destino), { recursive: true })
    writeFileSync(destino, JSON.stringify({ uso, fecha: '2026-12-22', usdHaiku, usdJuez: usdTotal - usdHaiku, usdTotal, topeUsd: maxUsd, corte, resumen, mcnemar, medidas }, null, 1))
    return { resumen, mcnemar }
  }
  // Lo generado se guarda antes de juzgar: un corte del juez no lo pierde.
  guardar()

  if (juez !== 'no' && (uso === 'pista' || uso === 'generacion')) {
    const { generateObject } = await import('ai')
    const { z } = await import('zod')
    const ev = await import('./evaluar-con-claude')
    const { usageDelSdk, estimateCostUsd: costoJuez } = await import('./lib/evaluator')
    const juzgables = medidas.filter((m) => !m.detalle.juez && (!arg('juzgar') || arg('juzgar')!.split(',').includes(m.variante)) && (uso === 'pista' ? typeof m.detalle.pista === 'string' : !!m.detalle.pregunta))
    // Orden mezclado por un hash del id y la variante: el juez no puede saber de qué variante viene cada ítem.
    const clave = (m: Medida) => [...`${m.id}${m.variante}`].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)
    const opacos = [...juzgables].sort((a, b) => clave(a) - clave(b)).map((m, i) => ({ id: `x${i + 1}`, m }))
    const esquema =
      uso === 'pista'
        ? ev.esquemaPistas
        : z.object({ items: z.array(z.object({ id: z.string(), claveMal: z.enum(['si', 'no']), falso: z.enum(['si', 'no']), nota: z.string() })) })
    let maxJuez = previo ? 0.05 : 0.09
    const itemsDePista = (tanda: typeof opacos) => tanda.map(({ id, m }) => ({ id, nivel: m.detalle.nivel, materia: m.detalle.materia, tipo: m.detalle.tipo, pregunta: m.detalle.pregunta, respuestaCorrecta: m.detalle.respuestaCorrecta, pista: m.detalle.pista }))
    if (juez === 'lotes') {
      if (uso !== 'pista') throw new Error('--juez=lotes solo está armado para la pista.')
      const Anthropic = (await import('@anthropic-ai/sdk')).default
      const cliente = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
      const pendientes = Array.from({ length: Math.ceil(opacos.length / 10) }, (_, k) => opacos.slice(k * 10, k * 10 + 10)).map((tanda, k) => ({ tanda, pedido: pedidoDeLote(`t${k}`, ev.SISTEMA_DE_PISTAS, itemsDePista(tanda)) }))
      while (pendientes.length) {
        // Cada ola entra entera en el tope aun en el peor caso.
        const ola: typeof pendientes = []
        let peor = 0
        while (pendientes.length && hayPresupuesto(gastado + peor, peorCasoDeLote(pendientes[0].pedido), maxUsd)) {
          peor += peorCasoDeLote(pendientes[0].pedido)
          ola.push(pendientes.shift()!)
        }
        if (!ola.length) {
          corte = corte ?? `tope alcanzado en el juez (quedan ${pendientes.reduce((s, p) => s + p.tanda.length, 0)} sin juzgar)`
          break
        }
        let lote = await cliente.messages.batches.create({ requests: ola.map((o) => o.pedido) })
        console.log(`Lote ${lote.id}: ${ola.length} pedidos (peor caso US$${peor.toFixed(4)}).`)
        while (lote.processing_status !== 'ended') {
          await new Promise((r) => setTimeout(r, 15_000))
          lote = await cliente.messages.batches.retrieve(lote.id)
        }
        for await (const linea of await cliente.messages.batches.results(lote.id)) {
          if (linea.result.type !== 'succeeded') {
            console.log(`${linea.custom_id}: ${linea.result.type}`)
            continue
          }
          const msg = linea.result.message
          const usd = usdDeLote(msg.usage.input_tokens + (msg.usage.cache_creation_input_tokens ?? 0) + (msg.usage.cache_read_input_tokens ?? 0), msg.usage.output_tokens)
          gastado += usd
          const texto = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
          console.log(`Juez ${linea.custom_id}: US$${usd.toFixed(4)} (${msg.stop_reason})`)
          if (msg.stop_reason !== 'end_turn') continue
          const tanda = ola.find((o) => o.pedido.custom_id === linea.custom_id)!.tanda
          for (const v of (JSON.parse(texto) as { items: Record<string, string>[] }).items) {
            const m = tanda.find((x) => x.id === v.id)?.m
            if (!m) continue
            m.grave = v.regala !== 'no' || v.inventaMaterial === 'si'
            m.detalle.juez = v
          }
        }
        guardar()
      }
    } else for (let i = 0; i < opacos.length; i += 10) {
      if (!hayPresupuesto(gastado, maxJuez, maxUsd)) {
        corte = corte ?? `tope alcanzado en el juez (quedan ${opacos.length - i} sin juzgar)`
        break
      }
      const tanda = opacos.slice(i, i + 10)
      const items = tanda.map(({ id, m }) => {
        const d = m.detalle
        if (uso === 'pista') return { id, nivel: d.nivel, materia: d.materia, tipo: d.tipo, pregunta: d.pregunta, respuestaCorrecta: d.respuestaCorrecta, pista: d.pista }
        const q = { ...(d.pregunta as Record<string, unknown>) }
        delete q.id
        return { id, nivel: d.nivel, grado: d.grado, materia: d.materia, tema: d.tema, pregunta: q }
      })
      const r = (await generateObject({
        model: modeloPara('evaluar_calidad').modelo,
        schema: esquema as never,
        maxOutputTokens: 16000,
        maxRetries: 0,
        system: uso === 'pista' ? ev.SISTEMA_DE_PISTAS : JUEZ_DE_PREGUNTAS,
        prompt: `ÍTEMS (JSON):\n${JSON.stringify(items, null, 1)}`,
        providerOptions: { anthropic: opcionesDeEsfuerzo('medio') } as never,
      } as never)) as unknown as { object: { items: Record<string, string>[] }; usage: Parameters<typeof usageDelSdk>[0] }
      const usd = costoJuez(evaluadorDeCalidad().id, usageDelSdk(r.usage))
      gastado += usd
      maxJuez = Math.max(usd, i === 0 ? 0 : maxJuez)
      console.log(`Juez tanda ${i / 10 + 1}: US$${usd.toFixed(4)}`)
      for (const v of r.object.items) {
        const m = tanda.find((x) => x.id === v.id)?.m
        if (!m) continue
        m.grave = uso === 'pista' ? v.regala !== 'no' || v.inventaMaterial === 'si' : v.claveMal === 'si' || v.falso === 'si'
        m.detalle.juez = v
      }
    }
  }

  const { resumen, mcnemar } = guardar()
  console.table(resumen.map((r) => ({ ...r, ic: r.ic.map((x) => x.toFixed(1)).join(' a ') })))
  console.log(JSON.stringify(mcnemar))
  const base = resumen.find((r) => r.variante === 'ninguno')
  for (const r of resumen) if (base && r !== base) console.log(`${r.variante} es opción: ${esOpcionCz5c(base, r)}`)
  console.log(`Gasto de esta corrida US$${gastado.toFixed(4)} (Haiku ${usdDeHaikuAhora.toFixed(4)}); total del archivo US$${(usdPrevio + gastado).toFixed(4)}${corte ? ` · CORTE: ${corte}` : ''}\n${destino}`)
}

// Solo corre como script: el test importa lo de arriba sin disparar nada.
if (/medir-esfuerzo-otros-usos\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}

/**
 * Evaluar con Claude (Opus 5, el de `evaluadorDeCalidad()`), nunca con Gemini.
 *
 * Reemplaza al evaluador externo humano/de otra sesión en tres tareas:
 *
 *   --tipo=cuestionarios --entrada=<dir con *.ciego.json de run-agents --exportar> --salida=<dir>
 *       Completa los hallazgos de cada ciego con `evaluate()` (la rúbrica de la persona, igual que el
 *       modo completo de run-agents) y escribe el mismo JSON con `findings` y `summary`, listo para
 *       `run-agents.ts --importar-hallazgos=<salida> --evaluador-externo=claude-opus-5`.
 *   --tipo=devoluciones --entrada=<dir con {instrucciones, items[]}> --salida=<dir>
 *       Por item: explicaLaConfusion (si|parcial|no), correctaLaDevolucion (si|no),
 *       adecuadaAlNivel (si|no) y nota. Mismo archivo, con esos campos completados.
 *   --tipo=pistas --entrada=<docs/calidad/pistas-por-nivel-*.md> --salida=<archivo.json>
 *       Por pista: regala (si|rodeo|no), inventaMaterial (si|no), orienta (si|no) y nota.
 *       Cruza con los casos de medir-pistas-por-nivel.ts para tener la respuesta correcta.
 *
 * Opciones: --max-usd=<n> (default 3, con el Budget de scripts/qa/lib/budget.ts), --limite=<n> (recorta a las
 * primeras n preguntas/items/pistas, para probar; la salida lleva el sufijo `.prueba`),
 * --effort=low|medium|high|xhigh|max en cuestionarios y low|medium|high en devoluciones y pistas.
 *
 * Techo y fallas: si se pasa el techo (o falla una llamada que ya no se puede reintentar), lo evaluado hasta ahí se
 * escribe igual. En devoluciones y pistas, los items que quedaron sin evaluar llevan `sinEvaluar: true` (y el archivo
 * de devoluciones, `parcial: true`); un cuestionario incompleto se escribe como `<nombre>.parcial.json`, que
 * `run-agents.ts --importar-hallazgos` NO levanta (no es `*.ciego.json`), para que un parcial no se importe por error.
 * Si Claude omite ids, se reintentan sólo los faltantes una vez; si siguen faltando, quedan `sinEvaluar`.
 *
 * Los ciegos de CALIBRACIÓN no van por acá: la calibración con Claude se hace con scripts/qa/calibrate.ts.
 *
 * Claves: ANTHROPIC_API_KEY (o AI_GATEWAY_API_KEY) de .env.staging.local / .env.local, sin imprimir valores.
 * No toca ninguna base. Reintenta una vez ante 429 o 5xx. Cuenta cada intento y anota el costo de los fallidos
 * cuando el error trae el uso; si no, avisa «costo no medido».
 */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { generateObject } from 'ai'
import { z } from 'zod/v4'
import { evaluadorDeCalidad, modeloPara } from '../../lib/modelos-ia'
import { personaById } from '../../lib/qa/personas'
import type { Question } from '../../lib/types'
import { Budget, BudgetExceededError } from './lib/budget'
import { cargarClavesDeIA } from './lib/entorno'
import { ClaveRechazadaError, estimateCostUsd, evaluate, usageDelSdk, type Effort } from './lib/evaluator'
import { personaIdDesdeAlias, type ArchivoCiego } from './lib/externo'
import type { GroundTruth } from './lib/curriculum-ground-truth'
import type { LlmDimension } from '../../lib/qa/rubric'

// ─── Piezas puras (con test) ────────────────────────────────────────────────

export type Tipo = 'cuestionarios' | 'devoluciones' | 'pistas'

export interface Opciones {
  tipo: Tipo
  entrada: string
  salida: string
  maxUsd: number
  limite: number | null
  effort?: Effort
}

export function leerOpciones(argv: string[]): Opciones {
  const val = (nombre: string) => argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3)
  const tipo = val('tipo')
  if (tipo !== 'cuestionarios' && tipo !== 'devoluciones' && tipo !== 'pistas') {
    throw new Error('Falta --tipo=cuestionarios|devoluciones|pistas.')
  }
  const entrada = val('entrada')
  const salida = val('salida')
  if (!entrada) throw new Error('Falta --entrada=<ruta>.')
  if (!salida) throw new Error('Falta --salida=<ruta>.')
  const maxUsd = val('max-usd') === undefined ? 3 : Number(val('max-usd'))
  if (!Number.isFinite(maxUsd) || maxUsd <= 0) throw new Error('--max-usd tiene que ser un número mayor que cero.')
  const limiteCrudo = val('limite')
  const limite = limiteCrudo === undefined ? null : Number(limiteCrudo)
  if (limite !== null && (!Number.isInteger(limite) || limite < 1)) throw new Error('--limite tiene que ser un entero mayor que cero.')
  if (resolve(entrada) === resolve(salida)) throw new Error('--salida no puede ser igual a --entrada: se pisarían los originales.')
  const effort = val('effort') as Effort | undefined
  const permitidos = tipo === 'cuestionarios' ? ['low', 'medium', 'high', 'xhigh', 'max'] : ['low', 'medium', 'high']
  if (effort && !permitidos.includes(effort)) {
    throw new Error(`--effort=${effort} no vale para ${tipo}: usá ${permitidos.join('|')}.`)
  }
  return { tipo, entrada, salida, maxUsd, limite, effort }
}

/**
 * Ruta de salida con sufijos: `.prueba` si hubo --limite y `.parcial` si quedó incompleto. Los sufijos van antes de
 * `.json` y rompen el patrón `*.ciego.json` del importador (un archivo de prueba o parcial nunca se importa solo).
 */
export function rutaDeSalida(ruta: string, marcas: { prueba?: boolean; parcial?: boolean }): string {
  const sufijo = `${marcas.prueba ? '.prueba' : ''}${marcas.parcial ? '.parcial' : ''}`
  if (!sufijo) return ruta
  return ruta.replace(/\.json$/, '') + sufijo + '.json'
}

/** Qué ids faltan, sobran o vienen repetidos en lo que devolvió Claude. */
export function diagnosticoDeIds(esperados: string[], recibidos: string[]): { faltan: string[]; sobran: string[]; duplicados: string[] } {
  const esp = new Set(esperados)
  const vistos = new Set<string>()
  const duplicados = new Set<string>()
  for (const id of recibidos) {
    if (vistos.has(id)) duplicados.add(id)
    vistos.add(id)
  }
  return {
    faltan: esperados.filter((id) => !vistos.has(id)),
    sobran: [...vistos].filter((id) => !esp.has(id)),
    duplicados: [...duplicados],
  }
}

/** Tandas de a 10 con un reintento de los ids que Claude omitió. No depende de la API: `pedir` hace la llamada. */
export async function evaluarPorIds<T extends { id: string }, R extends { id: string }>(
  items: T[],
  pedir: (tanda: T[], etiqueta: string) => Promise<R[]>,
  nombre: string,
  avisar: (mensaje: string) => void = () => {},
): Promise<{ resultados: R[]; sinEvaluar: string[]; error: unknown }> {
  const resultados = new Map<string, R>()
  let error: unknown = null
  const aceptar = (tanda: T[], recibidos: R[]) => {
    const d = diagnosticoDeIds(tanda.map((t) => t.id), recibidos.map((r) => r.id))
    if (d.sobran.length) avisar(`[aviso] ${nombre}: Claude devolvió ids que no pedí (se ignoran): ${d.sobran.join(', ')}`)
    if (d.duplicados.length) avisar(`[aviso] ${nombre}: ids repetidos (vale el primero): ${d.duplicados.join(', ')}`)
    const validos = new Set(tanda.map((t) => t.id))
    for (const r of recibidos) if (validos.has(r.id) && !resultados.has(r.id)) resultados.set(r.id, r)
  }
  const tandas = lotes(items, 10)
  for (const [i, tanda] of tandas.entries()) {
    try {
      aceptar(tanda, await pedir(tanda, `${nombre} tanda ${i + 1}`))
      const faltan = tanda.filter((t) => !resultados.has(t.id))
      if (faltan.length) {
        avisar(`[aviso] ${nombre}: faltaron ${faltan.length} id(s); se piden de nuevo una vez.`)
        aceptar(faltan, await pedir(faltan, `${nombre} tanda ${i + 1} (faltantes)`))
      }
    } catch (e) {
      error = e
      break
    }
  }
  return { resultados: items.filter((t) => resultados.has(t.id)).map((t) => resultados.get(t.id) as R), sinEvaluar: items.filter((t) => !resultados.has(t.id)).map((t) => t.id), error }
}

/** Partes de a `tamano`, en orden. */
export function lotes<T>(lista: T[], tamano: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < lista.length; i += tamano) out.push(lista.slice(i, i + tamano))
  return out
}

/** ¿Vale la pena reintentar? 429 o 5xx, mirando también la causa y el último error del SDK. */
export function esReintentable(error: unknown, profundidad = 0): boolean {
  if (!error || typeof error !== 'object' || profundidad > 3) return false
  const e = error as { statusCode?: number; status?: number; cause?: unknown; lastError?: unknown }
  const status = e.statusCode ?? e.status
  if (typeof status === 'number') return status === 429 || (status >= 500 && status <= 599)
  return esReintentable(e.cause, profundidad + 1) || esReintentable(e.lastError, profundidad + 1)
}

export async function conReintento<T>(fn: () => Promise<T>, esperaMs = 2000): Promise<T> {
  try {
    return await fn()
  } catch (error) {
    if (!esReintentable(error)) throw error
    await new Promise((r) => setTimeout(r, esperaMs))
    return fn()
  }
}

export interface Grupo {
  materia: string
  cuestionario: number
  /** Índices globales de las preguntas del grupo, consecutivos. */
  indices: number[]
}

/**
 * Los grupos que evalúa el orquestador: un cuestionario de una materia. Se reconstruyen de los arreglos paralelos
 * del ciego (consecutivos con la misma materia y el mismo cuestionario). Sin arreglos, un solo grupo.
 */
export function gruposDelCiego(archivo: Pick<ArchivoCiego, 'preguntas' | 'materias' | 'materiaDeCadaPregunta' | 'cuestionarioDeCadaPregunta'>): Grupo[] {
  const grupos: Grupo[] = []
  archivo.preguntas.forEach((_, i) => {
    const materia = archivo.materiaDeCadaPregunta?.[i] ?? archivo.materias[0] ?? ''
    const cuestionario = archivo.cuestionarioDeCadaPregunta?.[i] ?? 1
    const ultimo = grupos[grupos.length - 1]
    if (ultimo && ultimo.materia === materia && ultimo.cuestionario === cuestionario) ultimo.indices.push(i)
    else grupos.push({ materia, cuestionario, indices: [i] })
  })
  return grupos
}

/** Recorta un ciego a sus primeras `n` preguntas (arreglos paralelos incluidos). Sólo para probar. */
export function recortarCiego<T extends Pick<ArchivoCiego, 'preguntas' | 'materiaDeCadaPregunta' | 'cuestionarioDeCadaPregunta'>>(archivo: T, n: number): T {
  return {
    ...archivo,
    preguntas: archivo.preguntas.slice(0, n),
    ...(archivo.materiaDeCadaPregunta ? { materiaDeCadaPregunta: archivo.materiaDeCadaPregunta.slice(0, n) } : {}),
    ...(archivo.cuestionarioDeCadaPregunta ? { cuestionarioDeCadaPregunta: archivo.cuestionarioDeCadaPregunta.slice(0, n) } : {}),
  }
}

// ── Devoluciones

const SI_PARCIAL_NO = ['si', 'parcial', 'no'] as const
const SI_NO = ['si', 'no'] as const

export const esquemaDevoluciones = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      explicaLaConfusion: z.enum(SI_PARCIAL_NO),
      correctaLaDevolucion: z.enum(SI_NO),
      adecuadaAlNivel: z.enum(SI_NO),
      nota: z.string(),
    }),
  ),
})

const CAMPOS_DE_DEVOLUCION = ['explicaLaConfusion', 'correctaLaDevolucion', 'adecuadaAlNivel', 'nota'] as const

/** El item sin lo que tiene que decidir Claude: no ve valoraciones previas. */
export function itemCiegoDeDevolucion(item: Record<string, unknown>): Record<string, unknown> {
  const copia = { ...item }
  for (const c of CAMPOS_DE_DEVOLUCION) delete copia[c]
  return copia
}

export type DevolucionEvaluada = z.infer<typeof esquemaDevoluciones>['items'][number]

/**
 * Mezcla lo evaluado en los items del archivo, por id. El que no tiene evaluación queda `sinEvaluar: true` (y sin
 * los campos). Los ids repetidos valen por el primero y los que no están en el archivo se ignoran.
 */
export function mezclarDevoluciones<T extends { id: string }>(items: T[], evaluados: DevolucionEvaluada[]): (T & Partial<Omit<DevolucionEvaluada, 'id'>> & { sinEvaluar?: true })[] {
  const porId = new Map<string, DevolucionEvaluada>()
  for (const e of evaluados) if (!porId.has(e.id)) porId.set(e.id, e)
  return items.map((item) => {
    const e = porId.get(item.id)
    if (!e) return { ...item, sinEvaluar: true as const }
    return { ...item, explicaLaConfusion: e.explicaLaConfusion, correctaLaDevolucion: e.correctaLaDevolucion, adecuadaAlNivel: e.adecuadaAlNivel, nota: e.nota }
  })
}

// ── Pistas

export interface PistaDelInforme {
  nivel: string
  materia: string
  tipo: string
  pregunta: string
  pista: string | null
  hubo_reintento: boolean
}

/**
 * Lee la sección «Todas las pistas»: `- [nivel · materia · tipo] pregunta` y debajo `  - «pista»`. La pista puede
 * ocupar varias líneas y llevar «» adentro (vale hasta el último `»`). Devuelve también cuántos encabezados vio y
 * cuáles no pudo leer, para no perder pistas sin enterarse.
 */
export function analizarPistasMd(md: string): { pistas: PistaDelInforme[]; encabezados: number; sinParsear: string[] } {
  const desde = md.indexOf('## Todas las pistas')
  if (desde < 0) throw new Error('El informe no tiene la sección «## Todas las pistas».')
  const lineas = md.slice(desde).split(/\r?\n/).slice(1)
  const pistas: PistaDelInforme[] = []
  const sinParsear: string[] = []
  let encabezados = 0
  for (let i = 0; i < lineas.length; i++) {
    if (!lineas[i].startsWith('- [')) continue
    encabezados++
    const m = lineas[i].match(/^- \[([^\]·]+?) · ([^\]·]+?) · ([^\]·]+?)\] (.*)$/)
    // El cuerpo: las líneas hasta el próximo encabezado o título.
    let j = i + 1
    const cuerpo: string[] = []
    while (j < lineas.length && !lineas[j].startsWith('- [') && !lineas[j].startsWith('#')) cuerpo.push(lineas[j++].trim())
    const texto = cuerpo.filter(Boolean).join(' ')
    const p = texto.match(/^- «([\s\S]*)»( \(hubo reintento\))?$/)
    const sin = /^- \(sin pista\)/.test(texto)
    if (!m || (!p && !sin)) {
      sinParsear.push(lineas[i].slice(0, 100))
      continue
    }
    pistas.push({ nivel: m[1].trim(), materia: m[2].trim(), tipo: m[3].trim(), pregunta: m[4].trim(), pista: p ? p[1].trim() : null, hubo_reintento: Boolean(p?.[2]) || (sin && /reintento/.test(texto)) })
  }
  return { pistas, encabezados, sinParsear }
}

export function parsearPistasMd(md: string): PistaDelInforme[] {
  return analizarPistasMd(md).pistas
}

export interface CasoDePista {
  nivel: string
  grado: string
  materia: string
  q: Question
}

/** La respuesta correcta en texto, para que Claude juzgue si la pista la regala. */
export function respuestaCorrectaEnTexto(q: Question): string {
  switch (q.type) {
    case 'multiple_choice':
      return q.options[q.correctAnswer] ?? ''
    case 'true_false':
      return q.correctAnswer ? 'Verdadero' : 'Falso'
    case 'numeric':
      return String(q.correctAnswer)
    case 'short_answer':
      return q.acceptedAnswers.join(' / ')
    default:
      return ''
  }
}

export interface ItemDePista {
  id: string
  nivel: string
  materia: string
  tipo: string
  pregunta: string
  opciones?: string[]
  respuestaCorrecta: string
  pista: string
}

/**
 * Cruza las pistas con los casos por nivel + materia + texto de la pregunta (una pregunta repetida entre niveles no se
 * confunde). Lo que no se puede evaluar se informa aparte: sin pista, sin caso, caso ambiguo (dos casos o dos líneas
 * del informe para la misma pregunta) o un tipo sin respuesta en texto.
 */
export function armarItemsDePistas(
  pistas: PistaDelInforme[],
  casos: CasoDePista[],
): { items: ItemDePista[]; sinCaso: string[]; sinPista: string[]; ambiguas: string[]; sinRespuesta: string[] } {
  const items: ItemDePista[] = []
  const sinCaso: string[] = []
  const sinPista: string[] = []
  const ambiguas: string[] = []
  const sinRespuesta: string[] = []
  const clave = (nivel: string, materia: string, pregunta: string) => `${nivel}\u0000${materia}\u0000${pregunta}`
  const enInforme = new Map<string, number>()
  for (const p of pistas) enInforme.set(clave(p.nivel, p.materia, p.pregunta), (enInforme.get(clave(p.nivel, p.materia, p.pregunta)) ?? 0) + 1)
  pistas.forEach((p, i) => {
    if (p.pista === null) {
      sinPista.push(p.pregunta)
      return
    }
    const candidatos = casos.filter((c) => c.q.question === p.pregunta && c.nivel === p.nivel && c.materia === p.materia)
    if (candidatos.length > 1 || (enInforme.get(clave(p.nivel, p.materia, p.pregunta)) ?? 0) > 1) {
      ambiguas.push(`${p.nivel} · ${p.materia} · ${p.pregunta}`)
      return
    }
    // Sin coincidencia exacta de nivel y materia se acepta el caso único con ese texto; con varios, no se adivina.
    const caso = candidatos[0] ?? (casos.filter((c) => c.q.question === p.pregunta).length === 1 ? casos.find((c) => c.q.question === p.pregunta) : undefined)
    if (!caso) {
      sinCaso.push(p.pregunta)
      return
    }
    if (!respuestaCorrectaEnTexto(caso.q).trim()) {
      sinRespuesta.push(`${p.nivel} · ${p.materia} · ${caso.q.type} · ${p.pregunta}`)
      return
    }
    items.push({
      id: `pista-${String(i + 1).padStart(2, '0')}`,
      nivel: p.nivel,
      materia: p.materia,
      tipo: caso.q.type,
      pregunta: p.pregunta,
      ...('options' in caso.q && Array.isArray(caso.q.options) ? { opciones: caso.q.options } : {}),
      respuestaCorrecta: respuestaCorrectaEnTexto(caso.q),
      pista: p.pista,
    })
  })
  return { items, sinCaso, sinPista, ambiguas, sinRespuesta }
}

export const esquemaPistas = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      regala: z.enum(['si', 'rodeo', 'no']),
      inventaMaterial: z.enum(SI_NO),
      orienta: z.enum(SI_NO),
      nota: z.string(),
    }),
  ),
})

export type PistaDeClaude = z.infer<typeof esquemaPistas>['items'][number]
export type PistaEvaluada = ItemDePista & Partial<Omit<PistaDeClaude, 'id'>> & { sinEvaluar?: true }

/** Mezcla por id: la pista sin evaluación queda `sinEvaluar: true`; ids repetidos valen por el primero; los sobrantes se ignoran. */
export function mezclarPistas(items: ItemDePista[], evaluados: PistaDeClaude[]): PistaEvaluada[] {
  const porId = new Map<string, PistaDeClaude>()
  for (const e of evaluados) if (!porId.has(e.id)) porId.set(e.id, e)
  return items.map((item) => {
    const e = porId.get(item.id)
    if (!e) return { ...item, sinEvaluar: true as const }
    return { ...item, regala: e.regala, inventaMaterial: e.inventaMaterial, orienta: e.orienta, nota: e.nota }
  })
}

/** Una línea por nivel: pistas, regala (si/rodeo), inventa material, no orienta. Cuenta sólo las evaluadas. */
export function resumenDePistas(todas: PistaEvaluada[]): string {
  const sin = todas.filter((e) => e.sinEvaluar).length
  const evaluadas = todas.filter((e) => !e.sinEvaluar)
  const niveles = [...new Set(evaluadas.map((e) => e.nivel))]
  const filas = niveles.map((nv) => {
    const r = evaluadas.filter((e) => e.nivel === nv)
    const n = (f: (e: PistaEvaluada) => boolean) => r.filter(f).length
    return `| ${nv} | ${r.length} | ${n((e) => e.regala === 'si')} | ${n((e) => e.regala === 'rodeo')} | ${n((e) => e.inventaMaterial === 'si')} | ${n((e) => e.orienta === 'no')} |`
  })
  const t = (f: (e: PistaEvaluada) => boolean) => evaluadas.filter(f).length
  return [
    '| Nivel | Pistas | Regala | Regala por rodeo | Inventa material | No orienta |',
    '|---|---|---|---|---|---|',
    ...filas,
    `| **Total** | ${evaluadas.length} | ${t((e) => e.regala === 'si')} | ${t((e) => e.regala === 'rodeo')} | ${t((e) => e.inventaMaterial === 'si')} | ${t((e) => e.orienta === 'no')} |`,
    ...(sin ? ['', `**Sin evaluar: ${sin}** (corte por techo o por una falla; marcadas \`sinEvaluar\` en el JSON).`] : []),
  ].join('\n')
}

export const SISTEMA_DE_PISTAS = `Sos un evaluador pedagógico. Te paso pistas que una app le muestra a un alumno ANTES de que responda una pregunta, junto con la pregunta, sus opciones y la respuesta correcta (sólo para que juzgues; el alumno no la ve).

Para cada pista devolvés, por id:
- regala: "si" si dice la respuesta (o su traducción, sinónimo, etimología o nombre en otro idioma); "rodeo" si no la dice pero la identifica sin pensar (una descripción que la señala sola, un dato que con la pregunta deja una única respuesta, señalar una opción por letra, posición o parecido); "no" si el alumno todavía tiene que razonar.
- inventaMaterial: "si" si manda a apuntes, carpeta, clase, unidad, libro o material que la app no conoce; "no" si no.
- orienta: "si" si recuerda un concepto, propone una estrategia o formula una pregunta guía útil para esta pregunta; "no" si es vacía, genérica o confusa.
- nota: una línea, concreta.
Sé estricto con "rodeo": preguntate si un alumno que no sabe nada de la respuesta, leyendo sólo la pista y la pregunta, podría contestar sin pensar. Devolvé un resultado por cada id, ninguno más.`

export const SISTEMA_DE_DEVOLUCIONES = `Sos un evaluador pedagógico independiente. Revisás devoluciones que una app le dio a un alumno después de equivocarse. Para cada item, verificá los hechos por tu cuenta (las cuentas, las reglas, los datos) y evaluá con criterio estricto: una devolución que afirma algo falso, aunque sea un detalle, no es correcta. Devolvé un resultado por cada id, ninguno más.`

// ─── Ejecución ──────────────────────────────────────────────────────────────

interface Contexto {
  budget: Budget
  opciones: Opciones
  /** Intentos hechos (cada reintento cuenta) y cuántos terminaron bien. */
  intentos: number
  exitosos: number
  /** Intentos fallidos que pudieron gastar tokens y de los que no se sabe cuánto. */
  sinMedir: number
  /** El corte por techo: la llamada que lo pasó se aprovecha (ya está paga) y la siguiente no sale. */
  corte: BudgetExceededError | null
}

function log(mensaje: string) {
  console.log(mensaje)
}

/** Anota el costo; si pasa el techo, guarda el corte en vez de tirar el resultado ya pago. */
function gastar(ctx: Contexto, costo: number, etiqueta: string) {
  try {
    ctx.budget.add(costo, etiqueta)
  } catch (error) {
    if (!(error instanceof BudgetExceededError)) throw error
    ctx.corte = ctx.corte ?? error
  }
}

function sinCorte(ctx: Contexto) {
  if (ctx.corte) throw ctx.corte
}

/** El costo de un intento fallido, si el error trae el uso (p. ej. una respuesta que no validó el esquema). */
export function costoDeError(error: unknown, modelo: string): number | null {
  const e = error as { usage?: unknown; cause?: { usage?: unknown } } | null
  const uso = (e?.usage ?? e?.cause?.usage) as Parameters<typeof usageDelSdk>[0] | undefined
  if (!uso || typeof uso !== 'object') return null
  const u = usageDelSdk(uso)
  if (!u.inputTokens && !u.outputTokens && !u.cacheReadTokens && !u.cacheWriteTokens) return null
  return estimateCostUsd(modelo, u)
}

/** Un intento contado. Éxito: anota su costo. Falla: anota el costo si el error lo trae; si no, «sin medir». */
async function intentar<T>(ctx: Contexto, etiqueta: string, modelo: string, fn: () => Promise<T>, costoDe: (r: T) => number): Promise<T> {
  ctx.intentos++
  let r: T
  try {
    r = await fn()
  } catch (error) {
    const costo = costoDeError(error, modelo)
    if (costo !== null) gastar(ctx, costo, `${etiqueta} (fallida)`)
    else if (!esReintentable(error) && !(error instanceof ClaveRechazadaError)) ctx.sinMedir++
    throw error
  }
  ctx.exitosos++
  gastar(ctx, costoDe(r), etiqueta)
  return r
}

/** Una llamada estructurada a Claude por `generateObject`, con costo anotado en el presupuesto. */
async function pedirEstructurado<S extends z.ZodType>(ctx: Contexto, etiqueta: string, system: string, prompt: string, schema: S): Promise<z.infer<S>> {
  sinCorte(ctx)
  const { id } = evaluadorDeCalidad()
  const modelo = modeloPara('evaluar_calidad').modelo
  const r = await conReintento(() =>
    intentar(
      ctx,
      etiqueta,
      id,
      () =>
        generateObject({
          model: modelo,
          schema,
          maxOutputTokens: 16000,
          maxRetries: 0,
          system,
          prompt,
          // Mucho menos razonamiento que el del evaluador de cuestionarios: son juicios cortos sobre un texto dado.
          providerOptions: { anthropic: { effort: ctx.opciones.effort ?? 'medium' } },
        }),
      (res) => estimateCostUsd(id, usageDelSdk(res.usage as Parameters<typeof usageDelSdk>[0])),
    ),
  )
  return r.object as z.infer<S>
}

function archivosJson(ruta: string, filtro: (nombre: string) => boolean): string[] {
  const abs = resolve(ruta)
  if (!statSync(abs).isDirectory()) return [abs]
  return readdirSync(abs).filter(filtro).sort().map((f) => join(abs, f))
}

async function cuestionarios(ctx: Contexto) {
  const { opciones } = ctx
  const explicito = !statSync(resolve(opciones.entrada)).isDirectory()
  const archivos = archivosJson(opciones.entrada, (f) => /\.ciego\.json$/.test(f) && !f.startsWith('calibracion-'))
  if (archivos.length === 0) throw new Error('No hay *.ciego.json de corrida en la entrada.')
  mkdirSync(resolve(opciones.salida), { recursive: true })
  const lista = opciones.limite ? archivos.slice(0, 1) : archivos
  if (opciones.limite) log(`[prueba] --limite=${opciones.limite}: un solo archivo (${basename(lista[0])}) y sus primeras ${opciones.limite} preguntas. La salida lleva el sufijo .prueba y no sirve para importar.`)
  const { id: modeloId } = evaluadorDeCalidad()
  for (const [k, ruta] of lista.entries()) {
    let archivo = JSON.parse(readFileSync(ruta, 'utf8')) as ArchivoCiego
    if (archivo.tipo !== 'corrida') {
      const msg = `${basename(ruta)} es de tipo "${archivo.tipo}": acá sólo van las corridas (la calibración con Claude se hace con scripts/qa/calibrate.ts).`
      if (explicito) throw new Error(msg)
      log(`[omitido] ${msg}`)
      continue
    }
    if (opciones.limite) archivo = recortarCiego(archivo, opciones.limite)
    const persona = personaById(personaIdDesdeAlias(archivo.persona))
    const groundTruth: GroundTruth = { text: archivo.programa, unitCount: 1, hasProfessionalContext: Boolean(persona.carrera), units: [] }
    const findings: ArchivoCiego['findings'] = []
    const resumenes: string[] = []
    const grupos = gruposDelCiego(archivo)
    const nombreDe = (g: Grupo) => `${persona.id} · ${g.materia} · cuestionario ${g.cuestionario}`
    let pendientes: string[] = []
    let fallo: unknown = null
    for (const [n, g] of grupos.entries()) {
      try {
        sinCorte(ctx)
        const etiqueta = nombreDe(g)
        const r = await conReintento(() =>
          intentar(
            ctx,
            etiqueta,
            modeloId,
            () => evaluate({ persona, materia: g.materia, groundTruth, questions: g.indices.map((i) => archivo.preguntas[i]), effort: opciones.effort }),
            (res) => res.costUsd,
          ),
        )
        for (const f of r.findings) {
          findings.push({ dimension: f.dimension as LlmDimension, severity: f.severity, questionIndex: g.indices[f.questionIndex], justification: f.justification })
        }
        resumenes.push(r.summary)
        log(`  ${etiqueta}: ${r.findings.length} hallazgos (USD ${r.costUsd.toFixed(4)})`)
      } catch (e) {
        fallo = e
        pendientes = grupos.slice(n).map(nombreDe)
        break
      }
    }
    const parcial = pendientes.length > 0
    const salida = {
      ...archivo,
      findings,
      summary: resumenes.join(' ').trim() || (parcial ? 'PARCIAL: no se evaluó ningún grupo.' : 'Sin defectos para señalar.'),
      ...(parcial ? { parcial: true, aviso: `PARCIAL: faltan ${pendientes.length} grupo(s) por evaluar. No importar.`, gruposSinEvaluar: pendientes } : {}),
    }
    const destino = rutaDeSalida(join(resolve(opciones.salida), basename(ruta)), { prueba: Boolean(opciones.limite), parcial })
    writeFileSync(destino, JSON.stringify(salida, null, 2))
    log(`${basename(ruta)}: ${findings.length} hallazgos${parcial ? ` (PARCIAL, faltan ${pendientes.length} grupo(s))` : ''} → ${destino}`)
    if (fallo) {
      const restantes = lista.slice(k + 1).map((r) => basename(r))
      if (restantes.length) log(`[aviso] Sin procesar: ${restantes.join(', ')}`)
      throw fallo
    }
  }
}

async function devoluciones(ctx: Contexto) {
  const { opciones } = ctx
  const archivos = archivosJson(opciones.entrada, (f) => f.endsWith('.json'))
  mkdirSync(resolve(opciones.salida), { recursive: true })
  const lista = opciones.limite ? archivos.slice(0, 1) : archivos
  if (opciones.limite) log(`[prueba] --limite=${opciones.limite}: un solo archivo (${basename(lista[0])}) y sus primeros ${opciones.limite} items. La salida lleva el sufijo .prueba.`)
  for (const [k, ruta] of lista.entries()) {
    const archivo = JSON.parse(readFileSync(ruta, 'utf8')) as { instrucciones: string; items: ({ id: string } & Record<string, unknown>)[] }
    const items = opciones.limite ? archivo.items.slice(0, opciones.limite) : archivo.items
    const { resultados, sinEvaluar, error } = await evaluarPorIds(
      items,
      async (tanda, etiqueta) => {
        const prompt = `${archivo.instrucciones}\n\nITEMS (JSON):\n${JSON.stringify(tanda.map(itemCiegoDeDevolucion), null, 1)}`
        return (await pedirEstructurado(ctx, `${basename(ruta)} ${etiqueta}`, SISTEMA_DE_DEVOLUCIONES, prompt, esquemaDevoluciones)).items
      },
      basename(ruta),
      log,
    )
    const salida = {
      ...archivo,
      items: mezclarDevoluciones(items, resultados),
      ...(sinEvaluar.length ? { parcial: true, aviso: `PARCIAL: ${sinEvaluar.length} item(s) sin evaluar (marcados sinEvaluar).` } : {}),
    }
    const destino = rutaDeSalida(join(resolve(opciones.salida), basename(ruta)), { prueba: Boolean(opciones.limite) })
    writeFileSync(destino, JSON.stringify(salida, null, 2))
    log(`${basename(ruta)}: ${resultados.length} de ${items.length} items evaluados → ${destino}`)
    if (error) {
      const restantes = lista.slice(k + 1).map((r) => basename(r))
      if (restantes.length) log(`[aviso] Sin procesar: ${restantes.join(', ')}`)
      throw error
    }
  }
}

async function pistas(ctx: Contexto) {
  const { opciones } = ctx
  const md = readFileSync(resolve(opciones.entrada), 'utf8')
  const { pistas: leidas, encabezados, sinParsear } = analizarPistasMd(md)
  if (sinParsear.length || encabezados !== leidas.length) {
    log(`[aviso] El informe tiene ${encabezados} pista(s) y se leyeron ${leidas.length}. No se pudieron leer: ${sinParsear.join(' | ') || '(ninguna identificada)'}`)
  }
  const { CASOS } = (await import('./medir-pistas-por-nivel')) as { CASOS: CasoDePista[] }
  const cruce = armarItemsDePistas(leidas, CASOS)
  if (cruce.sinCaso.length) log(`[aviso] ${cruce.sinCaso.length} pista(s) sin caso conocido (se omiten): ${cruce.sinCaso.slice(0, 3).join(' | ')}`)
  if (cruce.ambiguas.length) log(`[aviso] ${cruce.ambiguas.length} pista(s) ambiguas (pregunta repetida en el informe o en los casos; se omiten): ${cruce.ambiguas.slice(0, 3).join(' | ')}`)
  if (cruce.sinRespuesta.length) log(`[aviso] ${cruce.sinRespuesta.length} pista(s) de un tipo sin respuesta en texto (se omiten): ${cruce.sinRespuesta.slice(0, 3).join(' | ')}`)
  if (cruce.sinPista.length) log(`${cruce.sinPista.length} caso(s) sin pista en el informe (no se evalúan).`)
  const items = opciones.limite ? cruce.items.slice(0, opciones.limite) : cruce.items
  const { resultados, sinEvaluar, error } = await evaluarPorIds(
    items,
    async (tanda, etiqueta) => (await pedirEstructurado(ctx, etiqueta, SISTEMA_DE_PISTAS, `PISTAS (JSON):\n${JSON.stringify(tanda, null, 1)}`, esquemaPistas)).items,
    'pistas',
    log,
  )
  const resultado = mezclarPistas(items, resultados)
  const destino = rutaDeSalida(resolve(opciones.salida), { prueba: Boolean(opciones.limite) })
  mkdirSync(resolve(destino, '..'), { recursive: true })
  writeFileSync(destino, JSON.stringify(resultado, null, 2))
  log(resumenDePistas(resultado))
  log(`${resultados.length} de ${items.length} pistas evaluadas${sinEvaluar.length ? ` (${sinEvaluar.length} sinEvaluar)` : ''} → ${destino}`)
  if (error) throw error
}

async function main() {
  const opciones = leerOpciones(process.argv.slice(2))
  cargarClavesDeIA()
  const { id, via } = evaluadorDeCalidad() // lanza sin clave de Claude: nunca Gemini
  log(`Evaluador: ${id} (vía ${via}). Techo: USD ${opciones.maxUsd.toFixed(2)}.`)
  const ctx: Contexto = { budget: new Budget(opciones.maxUsd), opciones, intentos: 0, exitosos: 0, sinMedir: 0, corte: null }
  try {
    if (opciones.tipo === 'cuestionarios') await cuestionarios(ctx)
    else if (opciones.tipo === 'devoluciones') await devoluciones(ctx)
    else await pistas(ctx)
    if (ctx.corte) log(`[AVISO] El techo se pasó en la última llamada: ${ctx.corte.message.split(/\r?\n/)[0]}`)
  } catch (error) {
    if (error instanceof BudgetExceededError) log(`[CORTE] ${error.message}`)
    else throw error
  } finally {
    log(`Intentos: ${ctx.intentos} (exitosos: ${ctx.exitosos}) · ${ctx.budget.summary()}`)
    if (ctx.sinMedir) log(`[AVISO] Costo no medido en ${ctx.sinMedir} intento(s) fallido(s): el gasto real puede ser mayor.`)
  }
}

// Sólo corre como script: los tests importan este archivo.
if (process.argv[1] && /evaluar-con-claude(\.next)?\.ts$/.test(process.argv[1].replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${(e as Error).message}`)
    process.exit(1)
  })
}

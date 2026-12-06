/**
 * AM9 — Las 15 preguntas de «Probá cómo es» (lib/muestra.ts, AG8), rehechas con Claude Haiku 5.5
 * y pasadas por un juez. Se queda con la mejor versión de cada una.
 *
 *   npx tsx scripts/qa/rehacer-muestra.ts                       # --simulado: sin IA ni gasto; informe a la carpeta temporal
 *   npx tsx scripts/qa/rehacer-muestra.ts --real --max-usd=1    # rehace y juzga con Haiku; informe a docs/calidad/
 *   npx tsx scripts/qa/rehacer-muestra.ts --real --max-usd=1 --escribir   # además reescribe lib/muestra.ts
 *
 * GUARDIA: en --real el script fija `MAESTRIA_MODELO_*=anthropic/claude-haiku-5-5` y
 * `MAESTRIA_MODELO_RESPALDO=ninguno` dentro del proceso, y ANTES de la primera llamada sale con
 * error si algún modelo resuelto no es de Anthropic (en este loop Gemini tiene tope USD 0).
 * El gasto se cuenta por proveedor y se corta antes de pasar `--max-usd`.
 *
 * El juez es el uso `evaluar_calidad` del registro (lib/modelos-ia.ts), el juez de AJ (claude-opus-5); antes estaba forzado a Haiku por el tope
 * de gasto; sus criterios son los de pregunta: correcta, sin doble respuesta, nivel adecuado, y si trae
 * pista, que no regale. El voseo se verifica además por regla (sin IA).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { z } from 'zod'
import { generateObject } from 'ai'
import type { Question } from '../../lib/types'

export const MODELO_HAIKU = 'anthropic/claude-haiku-5-5'
export const INFORME_REAL = 'docs/calidad/muestra-am9-2026-12-05.md'
/** Peor caso de una llamada (6000 entrada / 1500 salida): se usa para cortar ANTES de pasarse del tope. */
/** El juez de AJ. */
export const MODELO_JUEZ = 'anthropic/claude-opus-5'

export const PEOR_CASO_TOKENS = { entrada: 6000, salida: 1500 }

// ─── Funciones puras (con test) ──────────────────────────────────────────────

export interface Veredicto {
  ok: boolean
  problemas: string[]
  /** `false` en --simulado: nadie la juzgó. */
  juzgada: boolean
  /** El juez dijo que la pista (si hay) regala la respuesta. */
  pistaRegala?: boolean
}

export interface Candidata {
  origen: 'vieja' | 'nueva'
  pregunta: Question
  veredicto: Veredicto
}

export interface Eleccion {
  elegida: Candidata
  motivo: string
}

/**
 * Elige la mejor versión. Pasa la nueva → nueva. No pasa la nueva y pasa la vieja → vieja (se anota).
 * Ninguna pasa → la de menos problemas (empate: la vieja, que ya estaba revisada a mano).
 */
export function elegirMejor(vieja: Candidata, nueva: Candidata | null): Eleccion {
  if (!nueva) return { elegida: vieja, motivo: 'no hubo versión nueva (falló la generación o se cortó por el tope): se queda la vieja' }
  if (nueva.veredicto.ok) return { elegida: nueva, motivo: 'la nueva pasó el juez' }
  if (vieja.veredicto.ok) {
    return { elegida: vieja, motivo: `la nueva no pasó el juez (${nueva.veredicto.problemas.join('; ') || 'sin detalle'}) y la vieja sí: se queda la vieja` }
  }
  if (nueva.veredicto.problemas.length < vieja.veredicto.problemas.length) {
    return { elegida: nueva, motivo: 'ninguna pasó el juez; la nueva tiene menos problemas' }
  }
  return { elegida: vieja, motivo: 'ninguna pasó el juez; se queda la vieja (igual o menos problemas)' }
}

export interface ModeloResuelto {
  uso: string
  proveedor: string
  id: string
}

/** Lanza si algún modelo resuelto no es de Anthropic. Se llama antes de la primera llamada. */
export function verificarSoloAnthropic(resueltos: ModeloResuelto[]): void {
  if (resueltos.length === 0) throw new Error('Guardia: no se resolvió ningún modelo; no se llama a nada.')
  const ajenos = resueltos.filter((m) => m.proveedor !== 'anthropic')
  if (ajenos.length > 0) {
    throw new Error(
      'Guardia: en este loop sólo se puede gastar en Anthropic (Gemini tiene tope USD 0). Modelos que no son de Anthropic: ' +
        ajenos.map((m) => `${m.uso} → ${m.proveedor}/${m.id}`).join(', ') +
        '. Revisá ANTHROPIC_API_KEY o AI_GATEWAY_API_KEY: sin clave, el registro cae a Gemini.',
    )
  }
}

/** Las variables que el script fija dentro del proceso. */
export function entornoDeLaGuardia(usos: readonly string[]): Record<string, string> {
  const env: Record<string, string> = { MAESTRIA_MODELO_RESPALDO: 'ninguno' }
  for (const uso of usos) env[`MAESTRIA_MODELO_${uso.toUpperCase()}`] = MODELO_HAIKU
  // El juez es el de AJ (Opus 5): también es de Anthropic.
  env.MAESTRIA_MODELO_EVALUAR_CALIDAD = MODELO_JUEZ
  return env
}

export function costoUsd(precio: { input: number; output: number }, tokens: { entrada: number; salida: number }): number {
  return (tokens.entrada / 1_000_000) * precio.input + (tokens.salida / 1_000_000) * precio.output
}

/** Cuenta el gasto por proveedor y dice si la próxima llamada entra en el tope. */
export class Gasto {
  private porProveedor = new Map<string, number>()
  constructor(readonly maxUsd: number) {}
  agregar(proveedor: string, usd: number): void {
    this.porProveedor.set(proveedor, (this.porProveedor.get(proveedor) ?? 0) + usd)
  }
  get total(): number {
    return [...this.porProveedor.values()].reduce((a, b) => a + b, 0)
  }
  desglose(): Record<string, number> {
    return Object.fromEntries(this.porProveedor)
  }
  /** `true` si, aun en el peor caso, la llamada no hace pasar el total de `maxUsd`. */
  entra(peorCasoUsd: number): boolean {
    return this.total + peorCasoUsd <= this.maxUsd
  }
}

const TUTEO = /(?<![a-záéíóúñ])(tú|tienes|puedes|sabes|quieres|eres|calcula|resuelve|escribe|elige|selecciona|indica|completa|identifica|observa|piensa|recuerda)(?![a-záéíóúñ])/gi

/** Palabras de tuteo en el texto (vacío si está en voseo). */
export function palabrasDeTuteo(texto: string): string[] {
  const halladas = new Set<string>()
  for (const m of texto.matchAll(new RegExp(TUTEO.source, 'gi'))) halladas.add(m[1].toLowerCase())
  return [...halladas]
}

/** La muestra de hoy no trae pistas, pero si una pregunta la trae (`hint`/`pista`) también se juzga. */
export function pistaDe(q: Question): string | null {
  const r = q as unknown as { hint?: unknown; pista?: unknown }
  const p = typeof r.hint === 'string' ? r.hint : typeof r.pista === 'string' ? r.pista : null
  return p && p.trim() ? p : null
}

export function textoVisible(q: Question): string {
  const partes: string[] = [q.question, q.explanation]
  if (q.type === 'multiple_choice') partes.push(...q.options)
  const pista = pistaDe(q)
  if (pista) partes.push(pista)
  return partes.join(' ')
}

/** Forma válida para el motor, o la lista de motivos por los que no. */
export function problemasDeForma(q: Question): string[] {
  const p: string[] = []
  if (!q.question || q.question.trim().length < 15) p.push('enunciado demasiado corto')
  if (!q.explanation || q.explanation.trim().length < 40) p.push('explicación demasiado corta')
  if (q.type === 'multiple_choice') {
    if (!Array.isArray(q.options) || q.options.length !== 4) p.push('no tiene 4 opciones')
    else if (new Set(q.options.map((o) => o.trim().toLowerCase())).size !== 4) p.push('opciones repetidas')
    if (!Number.isInteger(q.correctAnswer) || q.correctAnswer < 0 || q.correctAnswer >= (q.options?.length ?? 0)) p.push('la correcta no apunta a una opción')
  } else if (q.type === 'true_false') {
    if (typeof q.correctAnswer !== 'boolean') p.push('la correcta no es verdadero/falso')
  } else if (q.type === 'numeric') {
    if (!Number.isFinite(q.correctAnswer)) p.push('la correcta no es un número')
  } else {
    p.push(`tipo no permitido en la muestra: ${q.type}`)
  }
  return p
}

/** La correcta, en texto legible. */
export function correctaEnTexto(q: Question): string {
  if (q.type === 'multiple_choice') return `${String.fromCharCode(65 + q.correctAnswer)}) ${q.options[q.correctAnswer]}`
  if (q.type === 'true_false') return q.correctAnswer ? 'Verdadero' : 'Falso'
  if (q.type === 'numeric') return String(q.correctAnswer)
  return ''
}

const ts = (s: string) => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, '\\n') + "'"

/** Una pregunta como la escribe `lib/muestra.ts`. */
export function renderizarPregunta(q: Question): string {
  const l: string[] = ['  {', `    id: ${ts(q.id)},`, `    type: ${ts(q.type)},`, `    topic: ${ts(q.topic)},`, `    topicName: ${ts(q.topicName)},`, `    question: ${ts(q.question)},`]
  if (q.type === 'multiple_choice') l.push(`    options: [${q.options.map(ts).join(', ')}],`)
  l.push(`    correctAnswer: ${String((q as { correctAnswer: unknown }).correctAnswer)},`)
  l.push('    explanation:', `      ${ts(q.explanation)},`, '  },')
  return l.join('\n')
}

/** Cambia el contenido de `const NOMBRE: Question[] = [ ... ]` conservando el resto del archivo. */
export function reemplazarArreglo(fuente: string, nombre: string, preguntas: Question[]): string {
  const re = new RegExp(`(const ${nombre}: Question\\[\\] = \\[\\r?\\n)[\\s\\S]*?(\\r?\\n\\]\\r?\\n)`)
  if (!re.test(fuente)) throw new Error(`No encontré «const ${nombre}: Question[] = [» en lib/muestra.ts`)
  const eol = fuente.includes('\r\n') ? '\r\n' : '\n'
  return fuente.replace(re, (_t, ini: string, fin: string) => ini + preguntas.map(renderizarPregunta).join('\n').replace(/\n/g, eol) + fin)
}

// ─── Contexto de cada pregunta (materia y grado no están en lib/muestra.ts) ───

export const CONTEXTO: Record<string, { materia: string; grado: string }> = {
  'muestra-primario-1': { materia: 'Matemática', grado: '4' },
  'muestra-primario-2': { materia: 'Matemática', grado: '2' },
  'muestra-primario-3': { materia: 'Matemática', grado: '4' },
  'muestra-primario-4': { materia: 'Lengua', grado: '4' },
  'muestra-primario-5': { materia: 'Ciencias Naturales', grado: '3' },
  'muestra-secundario-1': { materia: 'Matemática', grado: '2' },
  'muestra-secundario-2': { materia: 'Matemática', grado: '2' },
  'muestra-secundario-3': { materia: 'Historia', grado: '3' },
  'muestra-secundario-4': { materia: 'Física', grado: '3' },
  'muestra-secundario-5': { materia: 'Matemática', grado: '1' },
  'muestra-superior-1': { materia: 'Análisis Matemático', grado: '1' },
  'muestra-superior-2': { materia: 'Estadística', grado: '1' },
  'muestra-superior-3': { materia: 'Probabilidad y Estadística', grado: '1' },
  'muestra-superior-4': { materia: 'Bases de Datos', grado: '1' },
  'muestra-superior-5': { materia: 'Matemática Financiera', grado: '1' },
}

const ARREGLOS = { Primario: 'PRIMARIO', Secundario: 'SECUNDARIO', Superior: 'SUPERIOR' } as const

// ─── Esquemas ────────────────────────────────────────────────────────────────

const base = {
  question: z.string().describe('El enunciado, en voseo rioplatense.'),
  explanation: z.string().describe('Explicación de 1 a 3 oraciones que muestra el procedimiento.'),
}
const ESQUEMAS = {
  multiple_choice: z.object({ ...base, options: z.array(z.string()).length(4), correctAnswer: z.number().int().describe('Índice (0 a 3) de la única opción correcta.') }),
  true_false: z.object({ ...base, correctAnswer: z.boolean() }),
  numeric: z.object({ ...base, correctAnswer: z.number().describe('El resultado numérico exacto.') }),
} as const

const ESQUEMA_JUEZ = z.object({
  correcta: z.boolean().describe('La respuesta marcada como correcta es realmente correcta y la explicación no tiene errores.'),
  dobleRespuesta: z.boolean().describe('Hay más de una respuesta defendible, o ninguna, o el enunciado es ambiguo.'),
  nivelAdecuado: z.boolean().describe('Vocabulario y dificultad son adecuados al nivel y grado.'),
  pistaRegala: z.boolean().nullable().describe('Si hay pista: true si regala la respuesta. null si no hay pista.'),
  problemas: z.array(z.string()).describe('Cada problema en una frase corta. Vacío si no hay.'),
})

export function veredictoDelJuez(j: z.infer<typeof ESQUEMA_JUEZ>, q: Question): Veredicto {
  const problemas = [...j.problemas]
  if (!j.correcta) problemas.push('el juez la marca como incorrecta')
  if (j.dobleRespuesta) problemas.push('el juez ve doble respuesta o ambigüedad')
  if (!j.nivelAdecuado) problemas.push('el juez ve el nivel inadecuado')
  if (j.pistaRegala === true) problemas.push('la pista regala la respuesta')
  const tuteo = palabrasDeTuteo(textoVisible(q))
  if (tuteo.length) problemas.push(`tuteo: ${tuteo.join(', ')}`)
  problemas.push(...problemasDeForma(q))
  const unicos = [...new Set(problemas)]
  return { ok: unicos.length === 0 && j.correcta && !j.dobleRespuesta && j.nivelAdecuado && j.pistaRegala !== true, problemas: unicos, juzgada: true, pistaRegala: j.pistaRegala ?? undefined }
}

// ─── Informe ────────────────────────────────────────────────────────────────

export interface Fila {
  nivel: string
  eleccion: Eleccion
  vieja: Candidata
  nueva: Candidata | null
}

function bloque(c: Candidata): string {
  const q = c.pregunta
  const l: string[] = [`- **Enunciado:** ${q.question}`]
  if (q.type === 'multiple_choice') l.push(...q.options.map((o, i) => `  - ${String.fromCharCode(65 + i)}) ${o}`))
  l.push(`- **Correcta:** ${correctaEnTexto(q)}`)
  l.push(`- **Pista:** ${pistaDe(q) ?? 'sin pista'}`)
  l.push(`- **Explicación:** ${q.explanation}`)
  const v = c.veredicto
  l.push(`- **Juez:** ${!v.juzgada ? 'sin juzgar' : v.ok ? 'pasa' : 'NO pasa: ' + v.problemas.join('; ')}`)
  return l.join('\n')
}

export function armarInforme(filas: Fila[], datos: { modo: 'simulado' | 'real'; gasto: Gasto; escrito: boolean; cortes: string[] }): string {
  const nuevas = filas.filter((f) => f.eleccion.elegida.origen === 'nueva').length
  const l: string[] = [
    '# Las 15 preguntas de muestra, rehechas (AM9)',
    '',
    `Modo: **${datos.modo}**${datos.modo === 'simulado' ? ' (sin IA ni gasto: son las preguntas actuales, sin juzgar)' : ''}. Generación: Claude Haiku 5.5 · juez: el de AJ (Claude Opus 5).`,
    `Quedan **${nuevas} nuevas** y **${filas.length - nuevas} viejas**. \`lib/muestra.ts\` ${datos.escrito ? 'fue actualizado con las elegidas' : 'NO se tocó (falta correr con --escribir)'}.`,
    '',
    `Gasto: US$ ${datos.gasto.total.toFixed(4)} de US$ ${datos.gasto.maxUsd} · por proveedor: ${Object.entries(datos.gasto.desglose()).map(([p, v]) => `${p} US$ ${v.toFixed(4)}`).join(', ') || 'ninguno'}.`,
    '',
  ]
  if (datos.cortes.length) l.push('**Cortes y errores:** ' + datos.cortes.join(' · '), '')
  l.push('| Pregunta | Nivel | Tipo | Elegida | Juez |', '|---|---|---|---|---|')
  for (const f of filas) {
    const e = f.eleccion.elegida
    l.push(`| ${e.pregunta.id} | ${f.nivel} | ${e.pregunta.type} | ${e.origen} | ${!e.veredicto.juzgada ? 'sin juzgar' : e.veredicto.ok ? 'pasa' : 'no pasa'} |`)
  }
  l.push('')
  for (const f of filas) {
    const e = f.eleccion.elegida
    l.push(`## ${e.pregunta.id} · ${f.nivel} · ${e.pregunta.topicName}`, '', `**Elegida: ${e.origen}.** ${f.eleccion.motivo}.`, '', `### Versión elegida (${e.origen})`, bloque(e), '')
    const otra = e.origen === 'nueva' ? f.vieja : f.nueva
    if (otra) l.push(`### Descartada (${otra.origen})`, bloque(otra), '')
  }
  return l.join('\n')
}

// ─── Corrida ────────────────────────────────────────────────────────────────

function leerEnv(archivo: string): Record<string, string> {
  if (!existsSync(archivo)) return {}
  return Object.fromEntries(
    readFileSync(archivo, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map(([, k, v]) => [k, v.replace(/^["']|["']$/g, '')]),
  )
}

function enTextoParaJuez(q: Question): string {
  const l = [`Enunciado: ${q.question}`]
  if (q.type === 'multiple_choice') l.push(...q.options.map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`))
  l.push(`Tipo: ${q.type}`, `Respuesta marcada como correcta: ${correctaEnTexto(q)}`, `Explicación: ${q.explanation}`, `Pista: ${pistaDe(q) ?? '(no tiene)'}`)
  return l.join('\n')
}

async function main() {
  const args = process.argv.slice(2)
  const real = args.includes('--real')
  if (real && args.includes('--simulado')) throw new Error('--real y --simulado a la vez no tienen sentido.')
  const escribir = args.includes('--escribir')
  if (escribir && !real) throw new Error('--escribir sólo con --real: no se reescribe lib/muestra.ts con datos simulados.')
  const maxUsd = Number(args.find((a) => a.startsWith('--max-usd='))?.slice(10) ?? '1')
  if (!Number.isFinite(maxUsd) || maxUsd <= 0) throw new Error('--max-usd tiene que ser un número mayor que 0.')
  const salidaArg = args.find((a) => a.startsWith('--salida='))?.slice(9)
  const salida = salidaArg ?? (real ? join(process.cwd(), INFORME_REAL) : join(tmpdir(), 'muestra-am9-simulado.md'))

  const { PREGUNTAS_DE_MUESTRA, NIVELES_DE_MUESTRA } = await import('../../lib/muestra')
  const gasto = new Gasto(maxUsd)
  const filas: Fila[] = []
  const cortes: string[] = []

  if (!real) {
    for (const nivel of NIVELES_DE_MUESTRA) {
      for (const q of PREGUNTAS_DE_MUESTRA[nivel]) {
        const vieja: Candidata = { origen: 'vieja', pregunta: q, veredicto: { ok: true, problemas: [], juzgada: false } }
        filas.push({ nivel, vieja, nueva: null, eleccion: elegirMejor(vieja, null) })
      }
    }
  } else {
    // Claves: del entorno o de .env.staging.local (sólo las de Claude). Nunca se imprimen.
    const dotenv = leerEnv('.env.staging.local')
    for (const k of ['ANTHROPIC_API_KEY', 'AI_GATEWAY_API_KEY']) if (!process.env[k] && dotenv[k]) process.env[k] = dotenv[k]

    const { USOS_IA, modeloPara, evaluadorDeCalidad } = await import('../../lib/modelos-ia')
    Object.assign(process.env, entornoDeLaGuardia(USOS_IA))

    // GUARDIA: antes de la primera llamada, todo lo que se resuelve tiene que ser de Anthropic.
    const resueltos: ModeloResuelto[] = []
    for (const uso of USOS_IA) {
      const m = modeloPara(uso)
      resueltos.push({ uso, proveedor: m.proveedor, id: m.id })
      if (m.respaldoId) resueltos.push({ uso: `${uso} (respaldo)`, proveedor: 'respaldo', id: m.respaldoId })
    }
    const juez = evaluadorDeCalidad()
    resueltos.push({ uso: 'juez', proveedor: juez.id.startsWith('claude') ? 'anthropic' : 'otro', id: juez.id })
    verificarSoloAnthropic(resueltos)
    if (juez.id !== 'claude-opus-5') throw new Error(`Guardia: el juez quedó en ${juez.id} y no en el de AJ (claude-opus-5).`)

    const { MODEL_PRICING_USD_PER_MTOK } = await import('../../lib/ai-usage')
    const { buildEducationSystemPrompt } = await import('../../lib/education-context')
    const precioDe = (id: string) => MODEL_PRICING_USD_PER_MTOK[id] ?? MODEL_PRICING_USD_PER_MTOK['claude-opus-5']
    const generador = modeloPara('generar_cuestionario').modelo
    const modeloJuez = modeloPara('evaluar_calidad').modelo

    const llamar = async <T extends z.ZodTypeAny>(modelo: unknown, schema: T, system: string, prompt: string, idPrecio = 'claude-haiku-5-5'): Promise<z.infer<T> | null> => {
      const precio = precioDe(idPrecio)
      if (!gasto.entra(costoUsd(precio, PEOR_CASO_TOKENS))) return null
      const r = await generateObject({ model: modelo as never, schema, system, prompt, maxRetries: 1 })
      gasto.agregar('anthropic', costoUsd(precio, { entrada: r.usage?.inputTokens ?? PEOR_CASO_TOKENS.entrada, salida: r.usage?.outputTokens ?? PEOR_CASO_TOKENS.salida }))
      return r.object as z.infer<T>
    }

    const juzgar = async (q: Question, nivel: string, ctx: { materia: string; grado: string }): Promise<Veredicto | null> => {
      const j = await llamar(
        modeloJuez,
        ESQUEMA_JUEZ,
        'Sos un revisor pedagógico exigente de preguntas de cuestionario. Resolvé la pregunta por tu cuenta ANTES de mirar la respuesta marcada. Sé estricto: ante la duda, marcá el problema.',
        `Nivel: ${nivel}, grado/año: ${ctx.grado}, materia: ${ctx.materia}.\n\n${enTextoParaJuez(q)}\n\nEvaluá: ¿es correcta?, ¿hay doble respuesta o ambigüedad?, ¿el nivel es adecuado?, y si tiene pista, ¿regala la respuesta?`,
        'claude-opus-5',
      )
      return j ? veredictoDelJuez(j, q) : null
    }

    for (const nivel of NIVELES_DE_MUESTRA) {
      for (const q of PREGUNTAS_DE_MUESTRA[nivel]) {
        const ctx = CONTEXTO[q.id]
        if (!ctx) throw new Error(`Falta el contexto (materia y grado) de ${q.id} en CONTEXTO.`)
        if (q.type !== 'multiple_choice' && q.type !== 'true_false' && q.type !== 'numeric') throw new Error(`${q.id}: tipo ${q.type} fuera de la muestra`)
        // Una vieja sin juzgar no cuenta como mala: es la que estaba revisada a mano.
        let vieja: Candidata = { origen: 'vieja', pregunta: q, veredicto: { ok: true, problemas: [], juzgada: false } }
        let nueva: Candidata | null = null

        const system =
          buildEducationSystemPrompt({ nivel, grado: ctx.grado, materia: ctx.materia, contenido: { temas: [q.topicName] } }) +
          '\n\nESCRIBÍS UNA SOLA PREGUNTA DE UN CUESTIONARIO DE MUESTRA. Voseo rioplatense en todo (nada de «tú», «tienes», «calcula»: «calculá», «tenés»). Una única respuesta correcta, sin ambigüedad, verificable. En opción múltiple, distractores que salgan de errores reales y no sean obvios ni parecidos entre sí. No uses emojis.'
        const prompt = `Materia: ${ctx.materia}. Nivel: ${nivel}, grado/año ${ctx.grado}. Tema: ${q.topicName}. Tipo: ${q.type}.\nEjemplo de lo que ya hay (escribí OTRA pregunta del mismo tema, tipo y dificultad, no la copies):\n${enTextoParaJuez(q)}`
        try {
          const g = await llamar(generador, ESQUEMAS[q.type], system, prompt)
          if (g) {
            const generada = { ...q, ...g, id: q.id, topic: q.topic, topicName: q.topicName } as Question
            const v = await juzgar(generada, nivel, ctx)
            if (v) nueva = { origen: 'nueva', pregunta: generada, veredicto: v }
          }
          if (nueva && !nueva.veredicto.ok) {
            const vv = await juzgar(q, nivel, ctx)
            if (vv) vieja = { origen: 'vieja', pregunta: q, veredicto: vv }
          }
        } catch (e) {
          cortes.push(`${q.id}: ${e instanceof Error ? e.message.slice(0, 120) : String(e)}`)
        }
        if (!gasto.entra(costoUsd(precioDe('claude-opus-5'), PEOR_CASO_TOKENS))) cortes.push(`${q.id}: tope de US$ ${maxUsd} alcanzado`)
        const eleccion = elegirMejor(vieja, nueva)
        filas.push({ nivel, vieja, nueva, eleccion })
        console.log(`${q.id}: ${eleccion.elegida.origen} · gasto US$ ${gasto.total.toFixed(4)}`)
      }
    }
  }

  let escrito = false
  if (escribir) {
    const ruta = join(process.cwd(), 'lib/muestra.ts')
    let fuente = readFileSync(ruta, 'utf8')
    for (const nivel of NIVELES_DE_MUESTRA) {
      fuente = reemplazarArreglo(fuente, ARREGLOS[nivel], filas.filter((f) => f.nivel === nivel).map((f) => f.eleccion.elegida.pregunta))
    }
    writeFileSync(ruta, fuente)
    escrito = true
  }

  mkdirSync(dirname(salida), { recursive: true })
  writeFileSync(salida, armarInforme(filas, { modo: real ? 'real' : 'simulado', gasto, escrito, cortes }))
  console.log(`Informe: ${salida}`)
  console.log(`Gasto: US$ ${gasto.total.toFixed(4)} (${JSON.stringify(gasto.desglose())})`)
}

if (/rehacer-muestra\.ts$/.test(process.argv[1] ?? '')) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  })
}

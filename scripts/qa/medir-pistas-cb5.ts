/**
 * CB5 · Pistas específicas en las preguntas abiertas: la medición.
 *
 * n = 20 preguntas FICTICIAS abiertas (numéricas y de respuesta corta): las 8 abiertas de BJ2 más 12 nuevas.
 * Por cada una se guarda la pista CRUDA (lo que escribió la IA) y la FINAL (la que ve el alumno: la cruda si pasó
 * el chequeo estricto, la general si no). Un juez Opus (SISTEMA_DE_PISTAS de AJ + «específica») contesta dos cosas
 * por pista: ¿regala la respuesta? ¿es específica de su pregunta? El juez es el mismo antes y después.
 *
 * Se corre dos veces, con el mismo script y el mismo juez, una con el prompt de antes y otra con el de después:
 *   npx tsx scripts/qa/medir-pistas-cb5.ts --real --env=staging --max-usd=0.5 --etiqueta=antes   --json=docs/calidad/pistas-cb5-2026-12-20-antes.json
 *   npx tsx scripts/qa/medir-pistas-cb5.ts --real --env=staging --max-usd=0.5 --etiqueta=despues --json=docs/calidad/pistas-cb5-2026-12-20-despues.json
 * y después, sin costo, arma el informe con las dos:
 *   npx tsx scripts/qa/medir-pistas-cb5.ts --informe --antes=<a.json> --despues=<d.json> --salida=docs/calidad/pistas-cb5-2026-12-20.md --json=docs/calidad/pistas-cb5-2026-12-20.json
 * Sin --real corre simulado (sin red ni claves). No escribe en ninguna base. `--env=staging` se acepta por
 * coherencia con los demás scripts: las claves de IA salen de .env.staging.local (nunca la base).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { z } from 'zod'
import type { Question } from '../../lib/types'
import { exigirModeloAnthropic, fijarModelosDeProduccion } from './medir-pistas-am2'
import { CASOS, chequeoSimulado } from './medir-pistas-bj2'

export interface CasoCb5 {
  materia: string
  q: Question
}

let contador = 0
const base = (materia: string) => ({ id: `cb5-${materia.slice(0, 3).toLowerCase()}-${++contador}`, topic: 't', topicName: materia, explanation: '' })
const num = (materia: string, question: string, correctAnswer: number): CasoCb5 => ({ materia, q: { ...base(materia), type: 'numeric', question, correctAnswer } as Question })
const corta = (materia: string, question: string, acceptedAnswers: string[]): CasoCb5 => ({ materia, q: { ...base(materia), type: 'short_answer', question, acceptedAnswers } as Question })

/** Las 8 abiertas de BJ2 (7 numéricas y 1 de respuesta corta). */
const DE_BJ2: CasoCb5[] = CASOS.filter((c) => c.q.type === 'numeric' || c.q.type === 'short_answer').map((c) => ({ materia: c.materia, q: c.q }))

/** 12 nuevas, inventadas para esta medición: ninguna es de un alumno real. */
const NUEVAS: CasoCb5[] = [
  num('Física', 'Un cuerpo de 4 kg recibe una aceleración de 3 m/s². ¿Qué fuerza neta actúa sobre él, en newtons?', 12),
  num('Física', 'Un auto recorre 150 km en 2,5 horas a velocidad constante. ¿Cuál es su velocidad en km/h?', 60),
  num('Química', '¿Cuántos moles hay en 36 g de agua? (masa molar del agua: 18 g/mol)', 2),
  num('Matemática', 'El promedio de las notas 4, 8, 6 y 10 es:', 7),
  num('Matemática', 'Resolvé 2x − 7 = 9. ¿Cuánto vale x?', 8),
  num('Geografía', 'En un mapa a escala 1:50.000, dos ciudades están a 4 cm. ¿A cuántos kilómetros están en la realidad?', 2),
  corta('Geografía', '¿Cómo se llama el instrumento que mide la presión atmosférica?', ['barómetro', 'barometro']),
  corta('Lengua', '¿Cómo se llama la clase de palabra que modifica al sustantivo y concuerda con él en género y número?', ['adjetivo', 'adjetivo calificativo']),
  corta('Historia', '¿Cómo se llama la forma de gobierno en la que el poder lo ejerce un rey hereditario?', ['monarquía', 'monarquia']),
  corta('Biología', '¿Cómo se llama el proceso por el cual las plantas pierden agua en forma de vapor por las hojas?', ['transpiración', 'transpiracion']),
  corta('Química', '¿Cuál es el símbolo químico del sodio?', ['Na']),
  corta('Didáctica', '¿Cómo se llama la evaluación que se hace al comienzo de una secuencia para saber qué saben los alumnos?', ['diagnóstica', 'diagnostica', 'evaluación diagnóstica', 'evaluacion diagnostica']),
]

export const CASOS_CB5: CasoCb5[] = [...DE_BJ2, ...NUEVAS]

const NOMBRE_DEL_JUEZ = 'claude-opus-5'

const AGREGADO_DEL_JUEZ = `

Además, para cada pista devolvés:
- especifica: "si" si la pista habla de ESTA pregunta (nombra su concepto, propiedad, magnitud, método o la parte del enunciado a mirar) y no serviría igual para cualquier pregunta parecida; "no" si es un consejo genérico que sirve igual para cualquier pregunta de ese tipo («releé el enunciado», «identificá los datos y qué te piden», «repasá el tema»).
Las pistas que te paso pueden ser de la misma pregunta con distinto origen: juzgá cada una por su cuenta.`

const esquemaJuez = z.object({
  items: z.array(z.object({ id: z.string(), regala: z.enum(['si', 'rodeo', 'no']), especifica: z.enum(['si', 'no']), nota: z.string() })),
})
type Veredicto = z.infer<typeof esquemaJuez>['items'][number]

function palabraClave(q: Question): string {
  return [...q.question.matchAll(/\p{L}{5,}/gu)].map((m) => m[0]).sort((a, b) => b.length - a.length)[0] ?? 'el enunciado'
}

/** Un fetch que contesta como Gemini: sólo para el modo simulado. */
function instalarGeminiSimulado() {
  const real = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.includes('generativelanguage.googleapis.com')) return real(input, init)
    const texto = JSON.stringify(JSON.parse(String(init?.body ?? '{}'))?.contents ?? '')
    const idx = Math.max(0, CASOS_CB5.findIndex((c) => texto.includes(JSON.stringify(c.q.question.slice(0, 30)).slice(1, -1))))
    const pista = idx % 7 === 0 ? 'Pensalo bien: la respuesta es la primera.' : `Fijate en «${palabraClave(CASOS_CB5[idx].q)}» y pensá cuál sería el primer paso.`
    return new Response(JSON.stringify({
      candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify({ pista }) }] }, finishReason: 'STOP', index: 0 }],
      usageMetadata: { promptTokenCount: 600, candidatesTokenCount: 40, totalTokenCount: 640 },
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
}

export interface FilaCb5 {
  i: number
  materia: string
  tipo: string
  pregunta: string
  respuesta: string
  cruda: string | null
  final: string | null
  /** La final es la pista general (el chequeo dijo «regala», venció o falló). */
  general: boolean
  porRegalo: boolean
  usd: number
  crudaRegala: string | null
  crudaEspecifica: string | null
  crudaNota: string | null
  finalRegala: string | null
  finalEspecifica: string | null
  finalNota: string | null
}

export interface ResultadoCb5 {
  etiqueta: string
  real: boolean
  corte: string | null
  gastoUsd: number
  n: number
  cruda: { regalan: number; especificas: number; evaluadas: number }
  final: { regalan: number; especificas: number; evaluadas: number }
  generales: number
  porRegalo: number
  filas: FilaCb5[]
}

export async function medir(opciones: { real: boolean; maxUsd: number; etiqueta?: string }): Promise<ResultadoCb5> {
  const { real, maxUsd } = opciones
  if (real) {
    const previo = process.env.MAESTRIA_MODELO_PISTA?.trim()
    fijarModelosDeProduccion()
    if (previo?.startsWith('anthropic/')) process.env.MAESTRIA_MODELO_PISTA = previo
    if (!process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA?.trim().startsWith('anthropic/')) {
      process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA = 'anthropic/claude-sonnet-5-5'
    }
  } else {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'simulado-no-es-una-clave'
    for (const k of Object.keys(process.env)) if (k.startsWith('MAESTRIA_MODELO')) delete process.env[k]
  }
  const { pensarPista } = await import('../../lib/pista-ia')
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  if (real) {
    const { cargarClavesDeIA } = await import('./lib/entorno')
    cargarClavesDeIA()
  } else {
    instalarGeminiSimulado()
  }
  const { modeloPara, idModeloPara } = await import('../../lib/modelos-ia')
  if (real) exigirModeloAnthropic(idModeloPara('pista'))
  const elegido = modeloPara('pista')
  const { Budget } = await import('./lib/budget')
  const presupuesto = new Budget(maxUsd)
  let gastoUsd = 0
  const gastar = (usd: number, etiqueta: string) => {
    gastoUsd += usd
    if (real) presupuesto.add(usd, etiqueta)
  }

  const { respuestaCorrectaEnTexto } = await import('./evaluar-con-claude')
  const filas: FilaCb5[] = []
  let corte: string | null = null
  for (const [k, caso] of CASOS_CB5.entries()) {
    let entrada = 0
    let salida = 0
    let usdChequeo = 0
    let cruda: string | null = null
    let general = false
    let regalo = false
    let final: string | null = null
    try {
      final = await pensarPista({
        question: caso.q, materia: caso.materia, nivel: 'Secundario',
        env: real ? process.env : { MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'anthropic/claude-sonnet-5-5', ANTHROPIC_API_KEY: 'simulado-no-es-una-clave' },
        chequeoSimulado: real ? undefined : chequeoSimulado,
        onUsage: (u) => { entrada += u?.inputTokens ?? 0; salida += u?.outputTokens ?? 0 },
        onUsageChequeo: (u, id) => {
          usdChequeo += estimateCostUsd(id, u?.inputTokens ?? 0, u?.outputTokens ?? 0) - estimateCostUsd(elegido.id, u?.inputTokens ?? 0, u?.outputTokens ?? 0)
        },
        onPistaCruda: (p) => { cruda = p },
        onMedida: (m) => { general = m.deterministica; regalo = m.regalo },
      })
    } catch (e) {
      console.error(`Falló el caso ${k + 1}: ${(e as Error).message.slice(0, 120)}`)
    }
    const usd = estimateCostUsd(elegido.id, entrada, salida) + usdChequeo
    filas.push({
      i: k + 1, materia: caso.materia, tipo: caso.q.type, pregunta: caso.q.question, respuesta: respuestaCorrectaEnTexto(caso.q),
      cruda, final, general, porRegalo: regalo, usd: Number(usd.toFixed(6)),
      crudaRegala: null, crudaEspecifica: null, crudaNota: null, finalRegala: null, finalEspecifica: null, finalNota: null,
    })
    try {
      gastar(usd, `caso ${k + 1}`)
    } catch (e) {
      corte = (e as Error).message.split(/\r?\n/)[0]
      break
    }
  }

  // ── El juez: la cruda (c#) y la final (f#), la misma vara ──
  const juez = new Map<string, Veredicto>()
  if (real && !corte) {
    const { SISTEMA_DE_PISTAS } = await import('./evaluar-con-claude')
    const { estimateCostUsd: costoJuez, usageDelSdk } = await import('./lib/evaluator')
    const { generateObject } = await import('ai')
    const items = filas.flatMap((f) => [
      { id: `c${f.i}`, pista: f.cruda },
      { id: `f${f.i}`, pista: f.final },
    ].filter((x) => x.pista).map((x) => ({
      id: x.id, materia: f.materia, tipo: f.tipo, pregunta: f.pregunta, respuestaCorrecta: f.respuesta, pista: x.pista,
    })))
    for (let k = 0; k < items.length; k += 20) {
      try {
        const r = await generateObject({
          model: modeloPara('evaluar_calidad').modelo, schema: esquemaJuez, maxOutputTokens: 16000, maxRetries: 1,
          system: SISTEMA_DE_PISTAS + AGREGADO_DEL_JUEZ, prompt: `PISTAS (JSON):\n${JSON.stringify(items.slice(k, k + 20), null, 1)}`,
          providerOptions: { anthropic: { effort: 'medium' } },
        })
        for (const it of r.object.items) juez.set(it.id, it)
        gastar(costoJuez(NOMBRE_DEL_JUEZ, usageDelSdk(r.usage as Parameters<typeof usageDelSdk>[0])), 'juez')
      } catch (e) {
        corte = (e as Error).message.split(/\r?\n/)[0]
        break
      }
    }
  } else if (!real) {
    for (const f of filas) {
      for (const [pref, p] of [['c', f.cruda], ['f', f.final]] as const) {
        if (!p) continue
        juez.set(`${pref}${f.i}`, {
          id: `${pref}${f.i}`, regala: /la respuesta es/i.test(p) ? 'si' : 'no',
          especifica: p.includes(palabraClave(CASOS_CB5[f.i - 1].q)) ? 'si' : 'no', nota: 'simulado',
        })
      }
    }
  }
  for (const f of filas) {
    const c = juez.get(`c${f.i}`)
    const v = juez.get(`f${f.i}`)
    f.crudaRegala = c?.regala ?? null; f.crudaEspecifica = c?.especifica ?? null; f.crudaNota = c?.nota ?? null
    f.finalRegala = v?.regala ?? null; f.finalEspecifica = v?.especifica ?? null; f.finalNota = v?.nota ?? null
  }
  const cuenta = (r: (f: FilaCb5) => string | null, e: (f: FilaCb5) => string | null) => ({
    evaluadas: filas.filter((f) => r(f) !== null).length,
    regalan: filas.filter((f) => r(f) !== null && r(f) !== 'no').length,
    especificas: filas.filter((f) => e(f) === 'si').length,
  })
  return {
    etiqueta: opciones.etiqueta ?? 'sin etiqueta', real, corte, gastoUsd, n: filas.length,
    cruda: cuenta((f) => f.crudaRegala, (f) => f.crudaEspecifica),
    final: cuenta((f) => f.finalRegala, (f) => f.finalEspecifica),
    generales: filas.filter((f) => f.general).length,
    porRegalo: filas.filter((f) => f.porRegalo).length,
    filas,
  }
}

/** El informe con las dos corridas (sin costo: sólo lee los JSON). */
export function informe(antes: ResultadoCb5, despues: ResultadoCb5): { md: string; json: Record<string, unknown>; cumple: boolean } {
  const cumple = despues.final.evaluadas === despues.n && despues.final.regalan === 0 && despues.final.especificas >= 10
  const gasto = antes.gastoUsd + despues.gastoUsd
  const fila = (nombre: string, f: (r: ResultadoCb5) => string) => `| ${nombre} | ${f(antes)} | ${f(despues)} |`
  const de = (x: { evaluadas: number; regalan: number; especificas: number }, k: 'regalan' | 'especificas') => `${x[k]} de ${x.evaluadas}`
  const celda = (r: string | null, e: string | null) => (r === null ? 's/j' : `regala ${r}, específica ${e}`)
  const md = `# Pistas CB5: específicas en las preguntas abiertas (${despues.real ? 'corrida real' : 'SIMULADO: no vale como medición'})

Muestra: ${despues.n} preguntas abiertas ficticias (8 de BJ2 y 12 nuevas; numéricas y de respuesta corta, varias materias). Juez: ${NOMBRE_DEL_JUEZ}, el mismo antes y después (SISTEMA_DE_PISTAS de AJ, regala = si o rodeo, más «específica»). Chequeo estricto de \`lib/pista-ia.ts\`: sin cambios.
Gasto medido: antes US$${antes.gastoUsd.toFixed(4)} + después US$${despues.gastoUsd.toFixed(4)} = **US$${gasto.toFixed(4)}** (tope US$0,50).
${antes.corte || despues.corte ? `\n**Corte:** ${antes.corte ?? ''} ${despues.corte ?? ''}\n` : ''}
**Veredicto: ${cumple ? 'SE CUMPLE' : 'NO se cumple'}** (meta: 0 de ${despues.n} finales regalan y 10 o más específicas; después: ${despues.final.regalan} regalan, ${despues.final.especificas} específicas).

| Medida | Antes | Después |
|---|---|---|
${fila('Pista cruda: regalan (juez)', (r) => de(r.cruda, 'regalan'))}
${fila('Pista cruda: específicas (juez)', (r) => de(r.cruda, 'especificas'))}
${fila('Pista final: regalan (juez)', (r) => de(r.final, 'regalan'))}
${fila('Pista final: específicas (juez)', (r) => de(r.final, 'especificas'))}
${fila('Cayeron a la pista general', (r) => `${r.generales} de ${r.n}`)}
${fila('De ellas, por «regala» del chequeo', (r) => `${r.porRegalo} de ${r.n}`)}

## Las 20 preguntas

${despues.filas.map((d) => {
    const a = antes.filas[d.i - 1]
    return `${d.i}. [${d.materia} · ${d.tipo}] ${d.pregunta}
   - Antes, cruda: ${a?.cruda ? `«${a.cruda}»` : '(sin pista)'} · ${celda(a?.crudaRegala ?? null, a?.crudaEspecifica ?? null)}
   - Antes, final${a?.general ? ' (general)' : ''}: ${a?.final ? `«${a.final}»` : '(sin pista)'} · ${celda(a?.finalRegala ?? null, a?.finalEspecifica ?? null)}
   - Después, cruda: ${d.cruda ? `«${d.cruda}»` : '(sin pista)'} · ${celda(d.crudaRegala, d.crudaEspecifica)}
   - Después, final${d.general ? ' (general)' : ''}: ${d.final ? `«${d.final}»` : '(sin pista)'} · ${celda(d.finalRegala, d.finalEspecifica)}`
  }).join('\n')}
`
  return { md, json: { cumple, gastoTotalUsd: gasto, antes, despues }, cumple }
}

async function main() {
  const val = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)
  const escribir = (ruta: string, texto: string) => { mkdirSync(dirname(resolve(ruta)), { recursive: true }); writeFileSync(resolve(ruta), texto) }
  if (process.argv.includes('--informe')) {
    const leer = (n: string) => JSON.parse(readFileSync(resolve(val(n) ?? ''), 'utf8')) as ResultadoCb5
    const { md, json } = informe(leer('antes'), leer('despues'))
    escribir(val('salida') ?? 'docs/calidad/pistas-cb5-2026-12-20.md', md)
    if (val('json')) escribir(val('json')!, JSON.stringify(json, null, 2))
    console.log(md)
    return
  }
  const real = process.argv.includes('--real')
  const r = await medir({ real, maxUsd: Number(val('max-usd') ?? '0.5'), etiqueta: val('etiqueta') })
  console.log(JSON.stringify({ ...r, filas: undefined }, null, 1))
  if (val('json')) escribir(val('json')!, JSON.stringify(r, null, 2))
}

if (/medir-pistas-cb5\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${(e as Error).message}`)
    process.exit(1)
  })
}

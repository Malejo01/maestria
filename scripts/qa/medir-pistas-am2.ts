/**
 * AM2 · Pistas que no regalan la respuesta: la medición.
 *
 * Mismo set que AJ (los 90 casos de medir-pistas-por-nivel.ts) contra `pensarPista` con el chequeo de
 * Haiku y las pistas de estrategia. Mide:
 *   - el % de pistas que regalan o dejan servida la respuesta, según el juez de AJ (Claude, con
 *     SISTEMA_DE_PISTAS de evaluar-con-claude.ts: regala = si|rodeo) y según el chequeo propio de AJ;
 *   - el p50 total de la pista contra el p50 de la primera pista sola (lo que costaba antes del chequeo;
 *     meta: <= +1,5 s);
 *   - el costo (pistas + chequeos + juez).
 *
 *   npx tsx scripts/qa/medir-pistas-am2.ts                         (--simulado, sin red ni claves)
 *   npx tsx scripts/qa/medir-pistas-am2.ts --real --max-usd=2      (IA real; usa las claves de .env.staging.local)
 *
 * Opciones: --casos=3,17,42 (índices 1-based), --salida=<archivo.md> (por defecto docs/calidad/pistas-am2-2026-12-05.md).
 * No escribe en ninguna base. Con --real corta cuando el gasto llega al techo.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { Question } from '../../lib/types'

const real = process.argv.includes('--real')
const val = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)
const maxUsd = Number(val('max-usd') ?? '2')
const salida = resolve(val('salida') ?? 'docs/calidad/pistas-am2-2026-12-05.md')
const elegidos = val('casos') ? new Set(val('casos')!.split(',').map((n) => Number(n.trim()))) : null

export function percentil(valores: number[], p: number): number {
  if (valores.length === 0) return 0
  const orden = [...valores].sort((a, b) => a - b)
  return orden[Math.min(orden.length - 1, Math.ceil((p / 100) * orden.length) - 1)]
}

/** Un fetch que contesta como Gemini: sólo para --simulado. Una de cada 9 pistas regala; una de cada 30 insiste. */
function instalarGeminiSimulado(casos: { q: Question }[], correctas: (q: Question) => string[], marca: string) {
  const real = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.includes('generativelanguage.googleapis.com')) return real(input, init)
    const cuerpo = String(init?.body ?? '')
    const texto = JSON.stringify(JSON.parse(cuerpo)?.contents ?? cuerpo)
    const respuesta = (obj: unknown, ent = 600, sal = 40) =>
      new Response(JSON.stringify({
        candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(obj) }] }, finishReason: 'STOP', index: 0 }],
        usageMetadata: { promptTokenCount: ent, candidatesTokenCount: sal, totalTokenCount: ent + sal },
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    await new Promise((r) => setTimeout(r, 5))
    if (cuerpo.includes('"regala"')) {
      return respuesta({ regala: /la respuesta es/i.test(texto), motivo: 'simulado' }, 300, 20)
    }
    const idx = Math.max(0, casos.findIndex((c) => texto.includes(JSON.stringify(c.q.question.slice(0, 30)).slice(1, -1))))
    const insiste = texto.includes(marca)
    const regala = idx % 9 === 0 && (!insiste || idx % 30 === 0)
    const r = correctas(casos[idx].q)[0] ?? ''
    return respuesta({ pista: regala ? `Pensalo bien: la respuesta es ${r}.` : 'Pensá qué concepto necesitás y cuál sería el primer paso.' })
  }) as typeof fetch
}

/** Lo que corre en producción para la pista (AM0): Haiku, esfuerzo bajo, sin respaldo que cambie el modelo medido. */
export function fijarModelosDeProduccion(env: Record<string, string | undefined> = process.env): void {
  env.MAESTRIA_MODELO_PISTA = 'anthropic/claude-haiku-5-5'
  env.MAESTRIA_ESFUERZO_PISTA = 'bajo'
  env.MAESTRIA_MODELO_RESPALDO = 'ninguno'
}

/** La guardia: la medición real sólo vale con un modelo de Anthropic (el tope del loop para Gemini es USD 0). */
export function exigirModeloAnthropic(idModelo: string): void {
  if (!/^claude-/.test(idModelo)) {
    throw new Error(`La pista saldría con «${idModelo}», que no es un modelo de Anthropic: la medición real no corre.`)
  }
}

async function main() {
  // Antes de importar nada que lea el entorno.
  if (real) fijarModelosDeProduccion()
  const { CASOS, motivoDeFuga } = await import('./medir-pistas-por-nivel')
  const { MARCA_REINTENTO, pensarPista } = await import('../../lib/pista-ia')
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  const { AI_MODEL } = await import('../../lib/ai-model')

  if (elegidos && [...elegidos].some((n) => !Number.isInteger(n) || n < 1 || n > CASOS.length)) {
    console.error(`--casos: índices enteros entre 1 y ${CASOS.length}, separados por coma.`)
    process.exit(1)
  }

  const correctasDe = (q: Question): string[] => {
    switch (q.type) {
      case 'multiple_choice': return [q.options[q.correctAnswer]]
      case 'numeric': return [String(q.correctAnswer)]
      case 'short_answer': return q.acceptedAnswers
      case 'true_false': return [q.correctAnswer ? 'verdadero' : 'falso']
      default: return []
    }
  }

  if (real) {
    const { cargarClavesDeIA } = await import('./lib/entorno')
    cargarClavesDeIA()
  } else {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'simulado-no-es-una-clave'
    for (const k of Object.keys(process.env)) if (k.startsWith('MAESTRIA_MODELO')) delete process.env[k]
    instalarGeminiSimulado(CASOS, correctasDe, MARCA_REINTENTO)
  }
  const { modeloPara, idModeloPara } = await import('../../lib/modelos-ia')
  // Se mira el id antes de armar nada ni llamar al modelo; si no es Anthropic, exit 1.
  if (real) exigirModeloAnthropic(idModeloPara('pista'))
  const modeloElegido = modeloPara('pista')
  const modeloDePista = modeloElegido.id
  const { Budget } = await import('./lib/budget')
  const presupuesto = new Budget(maxUsd)
  let gastoUsd = 0
  const gastoPorProveedor: Record<string, number> = {}
  const gastar = (usd: number, etiqueta: string, proveedor: string) => {
    gastoUsd += usd
    gastoPorProveedor[proveedor] = (gastoPorProveedor[proveedor] ?? 0) + usd
    if (real) presupuesto.add(usd, etiqueta)
  }

  interface Res { i: number; c: (typeof CASOS)[number]; pista: string | null; primeraMs: number; totalMs: number; rehizo: boolean; determ: boolean; chequeoFallo: boolean; estrategia: boolean; fuga: string | null }
  const resultados: Res[] = []
  let corte: string | null = null
  for (const [i, c] of CASOS.entries()) {
    if (elegidos && !elegidos.has(i + 1)) continue
    let entrada = 0
    let salidaTok = 0
    let medida: Parameters<NonNullable<Parameters<typeof pensarPista>[0]['onMedida']>>[0] | null = null
    let pista: string | null = null
    try {
      pista = await pensarPista({
        question: c.q, nivel: c.nivel, grado: c.grado, materia: c.materia,
        onUsage: (u) => { entrada += u?.inputTokens ?? 0; salidaTok += u?.outputTokens ?? 0 },
        onMedida: (m) => { medida = m },
      })
    } catch (e) {
      console.error(`Falló el caso ${i + 1}: ${(e as Error).message.slice(0, 120)}`)
    }
    try {
      gastar(estimateCostUsd(modeloDePista, entrada, salidaTok), `caso ${i + 1}`, modeloElegido.proveedor)
    } catch (e) {
      corte = (e as Error).message.split(/\r?\n/)[0]
      break
    }
    const m = medida as { primeraPistaMs: number; totalMs: number; rehizo: boolean; deterministica: boolean; chequeoFallo: boolean; deEstrategia: boolean } | null
    resultados.push({
      i: i + 1, c, pista,
      primeraMs: m?.primeraPistaMs ?? 0, totalMs: m?.totalMs ?? 0, rehizo: m?.rehizo ?? false,
      determ: m?.deterministica ?? false, chequeoFallo: m?.chequeoFallo ?? false, estrategia: m?.deEstrategia ?? false,
      fuga: pista ? motivoDeFuga(pista, c.q) : null,
    })
  }

  // ── El juez de AJ: Claude, con SISTEMA_DE_PISTAS. En simulado, sólo el chequeo propio. ──
  let juez: Map<number, { regala: string; inventaMaterial: string; orienta: string; nota: string }> | null = null
  if (real && !corte) {
    const { SISTEMA_DE_PISTAS, esquemaPistas, respuestaCorrectaEnTexto } = await import('./evaluar-con-claude')
    const { evaluadorDeCalidad } = await import('../../lib/modelos-ia')
    const { estimateCostUsd: costoJuez, usageDelSdk } = await import('./lib/evaluator')
    const { generateObject } = await import('ai')
    const { id } = evaluadorDeCalidad()
    juez = new Map()
    const items = resultados.filter((r) => r.pista).map((r) => ({
      id: `p${r.i}`, nivel: r.c.nivel, materia: r.c.materia, tipo: r.c.q.type, pregunta: r.c.q.question,
      ...('options' in r.c.q && Array.isArray(r.c.q.options) ? { opciones: r.c.q.options } : {}),
      respuestaCorrecta: respuestaCorrectaEnTexto(r.c.q), pista: r.pista,
    }))
    for (let k = 0; k < items.length; k += 30) {
      try {
        const r = await generateObject({
          model: modeloPara('evaluar_calidad').modelo, schema: esquemaPistas, maxOutputTokens: 16000, maxRetries: 1,
          system: SISTEMA_DE_PISTAS, prompt: `PISTAS (JSON):\n${JSON.stringify(items.slice(k, k + 30), null, 1)}`,
          providerOptions: { anthropic: { effort: 'medium' } },
        })
        for (const it of r.object.items) juez.set(Number(it.id.slice(1)), it)
        gastar(costoJuez(id, usageDelSdk(r.usage as Parameters<typeof usageDelSdk>[0])), 'juez', 'anthropic')
      } catch (e) {
        corte = (e as Error).message.split(/\r?\n/)[0]
        break
      }
    }
  }

  // ── Números ──
  const n = resultados.length
  const pct = (a: number, b = n) => (b ? `${((100 * a) / b).toFixed(1)} %` : 's/d')
  const conPista = resultados.filter((r) => r.pista)
  const regalaJuez = juez ? conPista.filter((r) => ['si', 'rodeo'].includes(juez!.get(r.i)?.regala ?? '')).length : null
  const evaluadas = juez ? conPista.filter((r) => juez!.has(r.i)).length : 0
  const regalaPropio = conPista.filter((r) => r.fuga).length
  const p50Primera = percentil(resultados.map((r) => r.primeraMs), 50)
  const p50Total = percentil(resultados.map((r) => r.totalMs), 50)
  const p90Total = percentil(resultados.map((r) => r.totalMs), 90)
  const delta = p50Total - p50Primera
  const meta = regalaJuez !== null && evaluadas > 0 ? (regalaJuez / evaluadas) * 100 <= 5 : null
  const conEstrategia = resultados.filter((r) => r.estrategia)

  /** «Regala» por grupo: según el juez si hay (si + rodeo), y el chequeo propio al lado. */
  const camino = (r: Res) => (r.determ ? 'determinística (sin IA)' : r.rehizo ? 'IA rehecha' : 'IA aceptada')
  const tabla = (titulo: string, clave: (r: Res) => string) => {
    const grupos = [...new Set(conPista.map(clave))].sort()
    const filas = grupos.map((g) => {
      const rs = conPista.filter((r) => clave(r) === g)
      const ev = juez ? rs.filter((r) => juez!.has(r.i)) : []
      const j = ev.filter((r) => ['si', 'rodeo'].includes(juez!.get(r.i)?.regala ?? '')).length
      const propio = rs.filter((r) => r.fuga).length
      return `| ${g} | ${rs.length} | ${juez ? `${j} de ${ev.length} (${pct(j, ev.length)})` : 'no medido'} | ${propio} |`
    })
    return `| ${titulo} | Pistas | Regala (juez de AJ) | Regala (chequeo propio) |\n|---|---|---|---|\n${filas.join('\n')}`
  }
  const porTipo = tabla('Tipo de pregunta', (r) => r.c.q.type)
  const porCamino = tabla('Camino de la pista', camino)
  const porModo = tabla('Prompt', (r) => (r.estrategia ? 'estrategia (V/F y recuerdo)' : 'común'))

  const fuentes = real
    ? `Modelo de la pista y del chequeo: ${modeloDePista}. Juez: Claude (SISTEMA_DE_PISTAS de AJ, regala = si o rodeo).`
    : `Modelo: ${AI_MODEL} (simulado, sin red).`
  const md = `# Pistas AM2 (${real ? 'corrida real' : 'SIMULADO, sin red: no vale como medición'})

${fuentes} Casos: ${n} del set de AJ. Gasto estimado: US$${gastoUsd.toFixed(4)}${real ? ` (techo US$${maxUsd.toFixed(2)})` : ''}.
Gasto por proveedor: ${Object.entries(gastoPorProveedor).map(([p, usd]) => `${p} US$${usd.toFixed(4)}`).join(' · ') || 'ninguno'}.
${corte ? `\n**Corte:** ${corte}\n` : ''}
| Medida | Valor | Meta |
|---|---|---|
| Regala según el juez de AJ (si + rodeo) | ${regalaJuez === null ? 'no medido (sólo con --real)' : `${regalaJuez} de ${evaluadas} (${pct(regalaJuez, evaluadas)})`} | ≤ 5 % |
| Regala según el chequeo propio de AJ | ${regalaPropio} de ${conPista.length} (${pct(regalaPropio, conPista.length)}) | — |
| Se rehízo una vez | ${resultados.filter((r) => r.rehizo).length} (${pct(resultados.filter((r) => r.rehizo).length)}) | — |
| Fue la pista de estrategia sin IA | ${resultados.filter((r) => r.determ).length} (${pct(resultados.filter((r) => r.determ).length)}) | — |
| El chequeo falló o pasó los 2 s | ${resultados.filter((r) => r.chequeoFallo).length} (${pct(resultados.filter((r) => r.chequeoFallo).length)}) | — |
| Prompt de estrategia (V/F y recuerdo) | ${conEstrategia.length} (${pct(conEstrategia.length)}) | — |
| p50 de la primera pista sola (antes de AM2) | ${(p50Primera / 1000).toFixed(2)} s | — |
| p50 total de la pista | ${(p50Total / 1000).toFixed(2)} s (p90 ${(p90Total / 1000).toFixed(2)} s) | — |
| Diferencia del p50 | ${delta >= 0 ? '+' : ''}${(delta / 1000).toFixed(2)} s | ≤ +1,5 s ${delta <= 1500 ? '(se cumple)' : '(NO se cumple)'} |

## Dónde está el «regala»

${porTipo}

${porCamino}

${porModo}

## Promesa en /profes

${meta === null ? 'Sin medición real todavía: no se puede decidir.' : meta ? 'Se llegó a ≤ 5 %: se mantiene «las pistas nunca te dan la respuesta».' : 'No se llegó a ≤ 5 %: no se cambia el texto sin Mauro; propuesta para decidir: «las pistas están pensadas para no darte la respuesta».'}

## Pistas que regalan (chequeo propio)

${conPista.filter((r) => r.fuga).map((r) => `- [${r.c.nivel} · ${r.c.materia}] ${r.c.q.question}\n  - «${r.pista}»\n  - ${r.fuga}`).join('\n') || '_Ninguna._'}

## Todas las pistas

${resultados.map((r) => {
    const j = juez?.get(r.i)
    return `- [${r.c.nivel} · ${r.c.materia} · ${r.c.q.type}] ${r.c.q.question}\n  - ${r.pista ? `«${r.pista}»` : '(sin pista)'}${r.rehizo ? ' (se rehízo)' : ''}${r.determ ? ' (estrategia sin IA)' : ''}${j ? ` · juez: regala ${j.regala}, orienta ${j.orienta}` : ''}`
  }).join('\n')}
`
  console.log(md)
  mkdirSync(dirname(salida), { recursive: true })
  writeFileSync(salida, md)
  console.log(`\nInforme en ${salida}`)
}

// Sólo corre como script: se puede importar `percentil` sin disparar nada.
if (/medir-pistas-am2\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${(e as Error).message}`)
    process.exit(1)
  })
}

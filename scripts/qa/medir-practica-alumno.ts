/**
 * Tanda BE · BE1 — Medición de la práctica del alumno con el verificador de claves.
 *
 * Mide, por el mismo núcleo que la app (`generateQuiz`), cuánto tarda y cuánto cuesta una práctica de 10 preguntas:
 *
 *   antes     el camino viejo de la respuesta JSON del alumno: tandas en serie, sin verificador. Lo que espera el alumno
 *             hasta ver la primera pregunta es el total (la pantalla no es en vivo).
 *   despues   el camino nuevo: lotes en paralelo + verificador de claves con `soloVerificadas` (el alumno nunca ve una
 *             pregunta «sin verificar»). La primera pregunta es la primera que sale del servidor; el alumno de hoy igual
 *             recibe el JSON completo, así que para él cuenta el total.
 *   vivo      (opcional) en paralelo, sin verificador: separa lo que cuesta el verificador de lo que ahorra el paralelo.
 *
 * Nunca escribe en la base ni toca producción: sólo llama a los modelos. Sin `--real` usa IA simulada y no gasta.
 *
 *   npx tsx --tsconfig .claude/worktrees/be-a/tsconfig.json .claude/worktrees/be-a/scripts/qa/medir-practica-alumno.ts                         (en seco)
 *   npx tsx --tsconfig .claude/worktrees/be-a/tsconfig.json .claude/worktrees/be-a/scripts/qa/medir-practica-alumno.ts --real --env=staging --max-usd=1
 *
 * Opciones: --corridas=<por variante y pedido, por defecto 1> · --pedidos=<cuántos de PEDIDOS, por defecto 2> ·
 * --variantes=antes,despues,vivo · --verificador=haiku|sonnet (por defecto sonnet) · --max-usd=<tope, por defecto 1> ·
 * --salida=<md> · --timeout-ms=<plazo de la llamada a ciegas>
 *
 * Modelos (nunca Gemini): generación Haiku 5.5 con esfuerzo bajo, sin respaldo; verificador el elegido. La guardia corta
 * ANTES de la primera llamada si alguno no es de Anthropic. El costo sale de `estimateCostUsd` por tokens (no ve el
 * pensamiento: es una cota baja) y NO de `ai_usage_log`, porque el script no escribe ahí.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { exigirModelosAnthropic, fijarModelosDeProduccion, percentil, PEDIDOS, VARIANTES, type Pedido } from './medir-claves'

// ─── Lo que se importa en los tests (sin efectos) ────────────────────────────

export type NombreDeVariante = 'antes' | 'despues' | 'vivo'

export interface Corrida {
  variante: NombreDeVariante
  pedido: string
  pedidas: number
  llegaron: number
  /** Segundos hasta la primera pregunta (en `antes`, el total: no hay stream). */
  primeraS: number
  totalS: number
  costoUsd: number
  /** Cuántos veredictos fueron «sin verificar» o «mal» (para leer el porqué de un total largo). */
  sinVerificar: number
  malas: number
}

export interface Resumen {
  variante: NombreDeVariante
  corridas: number
  llegaronPromedio: number
  primera: { p50: number; p90: number }
  total: { p50: number; p90: number }
  /** Costo medio por práctica de 10 (se escala si el pedido fue de otra cantidad). */
  costoPorPractica10: number
  sinVerificar: number
  malas: number
}

export function resumir(variante: NombreDeVariante, corridas: Corrida[]): Resumen {
  const c = corridas.filter((x) => x.variante === variante)
  const prom = (f: (x: Corrida) => number) => (c.length ? c.reduce((s, x) => s + f(x), 0) / c.length : 0)
  return {
    variante,
    corridas: c.length,
    llegaronPromedio: prom((x) => x.llegaron),
    primera: { p50: percentil(c.map((x) => x.primeraS), 50), p90: percentil(c.map((x) => x.primeraS), 90) },
    total: { p50: percentil(c.map((x) => x.totalS), 50), p90: percentil(c.map((x) => x.totalS), 90) },
    costoPorPractica10: prom((x) => (x.pedidas > 0 ? (x.costoUsd * 10) / x.pedidas : 0)),
    sinVerificar: c.reduce((s, x) => s + x.sinVerificar, 0),
    malas: c.reduce((s, x) => s + x.malas, 0),
  }
}

/** La meta de BE1: la primera pregunta del camino nuevo, en p50 y p90, dentro de 12 s. */
export const META_PRIMERA_S = 12

export function cumpleMeta(r: Resumen): boolean {
  return r.corridas > 0 && r.primera.p90 <= META_PRIMERA_S
}

const s1 = (v: number) => v.toFixed(1).replace('.', ',')
const usd = (v: number) => `US$${v.toFixed(4).replace('.', ',')}`

export function armarInforme(corridas: Corrida[], datos: { simulado: boolean; fecha: string; gastoUsd: number; modelos: { generador: string; verificador: string } }): string {
  const orden: NombreDeVariante[] = ['antes', 'vivo', 'despues']
  const filas = orden
    .map((v) => resumir(v, corridas))
    .filter((r) => r.corridas > 0)
    .map((r) => `| ${r.variante} | ${r.corridas} | ${s1(r.llegaronPromedio)} | ${s1(r.primera.p50)} s | ${s1(r.primera.p90)} s | ${s1(r.total.p50)} s | ${s1(r.total.p90)} s | ${usd(r.costoPorPractica10)} | ${r.sinVerificar} | ${r.malas} |`)
  const despues = resumir('despues', corridas)
  const antes = resumir('antes', corridas)
  const veredicto =
    despues.corridas === 0
      ? 'Sin corridas de «despues»: no hay veredicto de la meta.'
      : `Meta (primera pregunta ≤ ${META_PRIMERA_S} s): ${cumpleMeta(despues) ? 'se cumple' : 'NO se cumple'} (p90 ${s1(despues.primera.p90)} s).` +
        (antes.corridas > 0 ? ` Costo por práctica de 10: ${usd(antes.costoPorPractica10)} antes, ${usd(despues.costoPorPractica10)} después.` : '')
  return `# BE1 · La práctica del alumno con el verificador (${datos.fecha})

${datos.simulado ? '**EN SECO**: IA simulada, sólo prueba el script; no sirve para decidir.' : 'Medición real, con modelos de Anthropic (staging; el script no escribe en la base).'}

Modelos: generación ${datos.modelos.generador} (esfuerzo bajo, sin respaldo) · verificador ${datos.modelos.verificador}.

| Variante | Corridas | Preguntas que llegan (prom.) | Primera p50 | Primera p90 | Total p50 | Total p90 | Costo por práctica de 10 | Sin verificar | Mal |
|---|---|---|---|---|---|---|---|---|---|
${filas.join('\n')}

${veredicto}

Costo total de la medición: ${usd(datos.gastoUsd)} (por tokens; no incluye pensamiento ni lo que no se registra si un plazo vence).

## Cómo leerlo

- **antes**: el camino viejo de la respuesta JSON. No hay stream: la «primera» es el total.
- **despues**: lotes en paralelo + verificador con \`soloVerificadas\`. La «primera» es la primera pregunta que sale del servidor (lo que vería un cliente en vivo); el cliente de hoy espera el JSON completo, o sea el total.
- **vivo**: en paralelo sin verificador, para separar el costo del verificador del efecto del paralelo.
- «Sin verificar» y «Mal» cuentan veredictos del verificador (una pregunta rehecha cuenta de nuevo).
`
}

// ─── Lo que corre sólo como script ───────────────────────────────────────────

const arg = (nombre: string) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3)

async function iaSimulada() {
  const { MockLanguageModelV3 } = await import('ai/test')
  let serie = 0
  const modelo = new MockLanguageModelV3({
    modelId: 'simulado',
    doGenerate: async (opciones) => {
      const texto = JSON.stringify(opciones.prompt)
      const n = Number(texto.match(/Genera (\d+) preguntas/)?.[1] ?? 3)
      await new Promise((r) => setTimeout(r, 40))
      const questions = Array.from({ length: n }, (_, i) => {
        serie++
        const a = serie + 10
        const b = serie * 3 + 7
        return { id: `q${i + 1}`, topic: 't1', topicName: 'Tema', type: 'multiple_choice', question: `Calculá ${a} + ${b} en el caso ${serie}.`, explanation: `Se suma ${a} y ${b}.`, options: [`${a + b}`, `${a + b + 1}`, `${a + b - 1}`, `${a + b + 2}`], correctAnswer: 0 }
      })
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ questions }) }],
        finishReason: { unified: 'stop' as const, raw: 'stop' },
        usage: { inputTokens: { total: 3000, noCache: 3000, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 90 * n, text: 90 * n, reasoning: 0 } },
        warnings: [],
      }
    },
  })
  const llamar = async ({ tarea, prompt }: { tarea: string; prompt: string }) => {
    await new Promise((r) => setTimeout(r, 15))
    const usage = { inputTokens: 500, outputTokens: 60 }
    if (tarea === 'resolver') {
      const m = prompt.match(/(\d+) \+ (\d+)/)
      const suma = m ? Number(m[1]) + Number(m[2]) : NaN
      const op = [...prompt.matchAll(/^([A-J])\) (-?\d+)$/gm)].map((x) => ({ letra: x[1], valor: Number(x[2]) }))
      return { objeto: { respuesta: op.find((o) => o.valor === suma)?.letra ?? 'A', justificacion: 'simulado' }, usage }
    }
    return { objeto: { sostiene: true, motivo: 'simulado' }, usage }
  }
  return { modelo, llamar }
}

async function main() {
  const real = process.argv.includes('--real')
  const maxUsd = arg('max-usd') === undefined ? 1 : Number(arg('max-usd'))
  if (!Number.isFinite(maxUsd) || maxUsd < 0) throw new Error(`--max-usd=${arg('max-usd')} no es un número válido.`)
  const corridasPorPedido = Math.max(1, Number(arg('corridas')) || 1)
  const cantidadDePedidos = Math.max(1, Number(arg('pedidos')) || 2)
  const variantes = (arg('variantes') ?? 'antes,despues').split(',').map((v) => v.trim()).filter((v): v is NombreDeVariante => ['antes', 'despues', 'vivo'].includes(v))
  const salida = resolve(arg('salida') ?? 'docs/calidad/practica-alumno-2026-12-09.md')
  const N = 10
  // Pedidos variados y sin base de datos (Secundario no consulta el currículum): mat-7, his-1, bio-1, mat-2.
  const elegidos: Pedido[] = ['mat-7', 'his-1', 'bio-1', 'mat-2'].map((id) => PEDIDOS.find((p) => p.id === id)).filter((p): p is Pedido => !!p).slice(0, cantidadDePedidos)

  if (real) {
    if (!process.argv.includes('--env=staging')) throw new Error('Lo real sólo corre con --env=staging (y no escribe en ninguna base).')
    fijarModelosDeProduccion(process.env, VARIANTES[arg('verificador') === 'haiku' ? 'haiku' : 'sonnet'])
    exigirModelosAnthropic(process.env, { verificador: true })
    const { cargarClavesDeIA } = await import('./lib/entorno')
    cargarClavesDeIA()
    if (!process.env.ANTHROPIC_API_KEY && !process.env.AI_GATEWAY_API_KEY) {
      console.log('No hay ANTHROPIC_API_KEY ni AI_GATEWAY_API_KEY (ni en el entorno ni en .env.staging.local): la medición real se saltea.')
      return
    }
  }

  const { generateQuiz } = await import('../../lib/quiz-generation')
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  const { PLAZO_DE_VERIFICACION_MS } = await import('../../lib/verificar-pregunta')
  const ia = real ? null : await iaSimulada()
  const ids = real
    ? await (async () => {
        const { idModeloPara } = await import('../../lib/modelos-ia')
        return { generador: idModeloPara('generar_cuestionario'), verificador: idModeloPara('verificar_pregunta') }
      })()
    : { generador: 'simulado', verificador: 'simulado' }
  const timeoutMs = Number(arg('timeout-ms')) || PLAZO_DE_VERIFICACION_MS

  console.log(real ? `REAL · tope ${usd(maxUsd)} · variantes ${variantes.join(',')} · ${elegidos.length} pedidos × ${corridasPorPedido}` : `EN SECO (IA simulada) · variantes ${variantes.join(',')} · ${elegidos.length} pedidos × ${corridasPorPedido}`)

  let gastado = 0
  const corridas: Corrida[] = []
  const costoDe = (modelo: string, i = 0, o = 0) => estimateCostUsd(modelo.replace(/^anthropic\//, ''), i, o)
  // Lo que cuesta una práctica de 10 con verificador, para no EMPEZAR una que el tope no cubre.
  const ESTIMADO_USD = 0.05

  parar: for (let k = 1; k <= corridasPorPedido; k++) {
    for (const pedido of elegidos) {
      for (const variante of variantes) {
        if (real && gastado + ESTIMADO_USD > maxUsd) {
          console.log(`Se frena antes de ${variante}/${pedido.id}: ${usd(gastado)} gastados (tope ${usd(maxUsd)}).`)
          break parar
        }
        let costo = 0
        let sinVerificar = 0
        let malas = 0
        let llegaron = 0
        let primera: number | null = null
        const t0 = performance.now()
        const topics = pedido.temas.map((name, i) => ({ id: `t${i + 1}`, name }))
        const params = {
          subject: pedido.materia,
          subjectUnits: [{ name: 'Unidad 1', topics }],
          topics,
          mode: 'practico',
          previousQuestions: [],
          questionCount: N,
          nivel: pedido.nivel,
          grado: pedido.grado,
          carrera: '',
          difficulty: 'intermedio',
          explicitQuestionTypes: pedido.tipos,
        }
        const alUsoGenerador = (u?: { inputTokens?: number; outputTokens?: number }) => {
          costo += costoDe(ids.generador, u?.inputTokens ?? 0, u?.outputTokens ?? 0)
        }
        const enVivo = {
          alPregunta: () => {
            llegaron++
            if (primera === null) primera = (performance.now() - t0) / 1000
          },
        }
        const verificador = {
          ...(ia ? { llamar: ia.llamar as never } : {}),
          soloVerificadas: true,
          timeoutMs,
          alUso: ({ usage }: { ok: boolean; usage?: { inputTokens?: number; outputTokens?: number } }) => {
            costo += costoDe(ids.verificador, usage?.inputTokens ?? 0, usage?.outputTokens ?? 0)
          },
          alVeredicto: ({ estado }: { estado: string }) => {
            if (estado === 'sin_verificar') sinVerificar++
            if (estado === 'mal') malas++
          },
        }
        try {
          const modelo = ia ? { modelo: ia.modelo as never } : {}
          const r =
            variante === 'antes'
              ? await generateQuiz(params as never, alUsoGenerador, undefined, { ...modelo })
              : await generateQuiz(params as never, alUsoGenerador, undefined, { ...modelo, enVivo, ...(variante === 'despues' ? { verificador } : {}) })
          if (r.ok && variante === 'antes') llegaron = r.questions.length
        } catch (e) {
          console.log(`${variante}/${pedido.id}: ERROR ${(e instanceof Error ? e.message : String(e)).slice(0, 160)}`)
        }
        const totalS = (performance.now() - t0) / 1000
        gastado += costo
        corridas.push({ variante, pedido: pedido.id, pedidas: N, llegaron, primeraS: primera ?? totalS, totalS, costoUsd: costo, sinVerificar, malas })
        console.log(`${variante}/${pedido.id} #${k}: ${llegaron}/${N} · primera ${s1(primera ?? totalS)} s · total ${s1(totalS)} s · ${usd(costo)} · acumulado ${usd(gastado)}`)
      }
    }
  }

  const texto = armarInforme(corridas, { simulado: !real, fecha: '2026-12-09', gastoUsd: gastado, modelos: ids })
  const destino = real ? salida : salida.replace(/\.md$/, '.simulado.md')
  mkdirSync(dirname(destino), { recursive: true })
  writeFileSync(destino, texto, 'utf8')
  console.log(`\n${texto}\nEscrito en ${destino}`)
}

// Sólo corre como script: los tests importan lo de arriba sin disparar nada.
if (/medir-practica-alumno\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}

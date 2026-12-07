/**
 * Tanda BB · BB1 — Mide cuántas preguntas extrae bien la IA de 3 exámenes ficticios
 * (qa-fixtures/bb1: PDF, Word y foto) y qué dice el verificador de claves de lo extraído.
 *
 *   npx tsx scripts/qa/medir-extraer-examenes.ts                       (en seco: IA simulada, sin gasto)
 *   npx tsx scripts/qa/medir-extraer-examenes.ts --real --env=staging --max-usd=3
 *
 * Real: extrae con Haiku 5.5 (uso `extraer_preguntas`) y verifica con Sonnet 5.5 (uso `verificar_pregunta`),
 * salvo que ya haya variables `MAESTRIA_MODELO_*` puestas. No toca ninguna base de datos ni guarda nada.
 * Las claves salen del entorno o de .env.staging.local (nunca se imprimen). `--max-usd` corta al pasarse.
 * Escribe docs/calidad/extraer-examenes-<fecha>.md (o `--salida=`).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)
const MIMES: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  png: 'image/png',
}

interface Esperada {
  tipo: string
  correcta: number | boolean | null
}
export interface ComparacionDeExamen {
  esperadas: number
  extraidas: number
  tipoOk: number
  claveOk: number
  /** Sin clave marcada por la IA: no cuenta como error de clave (queda para revisar). */
  sinClave: number
}

/** Compara lo extraído (en orden) con lo esperado. Puro. */
export function compararConEsperadas(
  extraidas: { tipo: string; pregunta: Record<string, unknown>; revisar: string[] }[],
  esperadas: Esperada[],
): ComparacionDeExamen {
  let tipoOk = 0
  let claveOk = 0
  let sinClave = 0
  esperadas.forEach((e, i) => {
    const x = extraidas[i]
    if (!x || x.tipo !== e.tipo) return
    tipoOk++
    if (e.correcta === null) return
    if (x.revisar.includes('sin_clave') || x.revisar.includes('sin_resultado')) {
      sinClave++
      return
    }
    if (x.pregunta.correctAnswer === e.correcta) claveOk++
  })
  return { esperadas: esperadas.length, extraidas: extraidas.length, tipoOk, claveOk, sinClave }
}

async function main() {
  const real = process.argv.includes('--real')
  const maxUsd = Number(arg('max-usd')) || 3
  if (real) {
    if (!process.argv.includes('--env=staging')) throw new Error('Lo real sólo corre con --env=staging.')
    const { cargarClavesDeIA } = await import('./lib/entorno')
    cargarClavesDeIA()
    process.env.MAESTRIA_MODELO_EXTRAER_PREGUNTAS ||= 'anthropic/claude-haiku-5-5'
    process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA ||= 'anthropic/claude-sonnet-5-5'
    if (!process.env.ANTHROPIC_API_KEY && !process.env.AI_GATEWAY_API_KEY) {
      console.log('No hay ANTHROPIC_API_KEY ni AI_GATEWAY_API_KEY (ni en el entorno ni en .env.staging.local): la medición real se saltea.')
      return
    }
  }

  const { candidatasDe } = await import('../../lib/extraer-preguntas')
  const { leerExamen, llamadaDeExtraccion } = await import('../../lib/extraer-preguntas-server')
  const { verificarExtraida } = await import('../../lib/verificar-extraida')
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  const { modeloPara, idModeloPara } = await import('../../lib/modelos-ia')

  const carpeta = resolve('qa-fixtures/bb1')
  const esperadas = JSON.parse(readFileSync(join(carpeta, 'esperadas.json'), 'utf8')) as Record<string, { temaDelExamen: string; preguntas: Esperada[] }>
  const temas = ['Ecuaciones', 'Funciones', 'La célula', 'Fotosíntesis', 'Revolución de Mayo']
  let gastado = 0
  const lineas: string[] = []
  const motivos: string[] = []
  const totales = { esperadas: 0, extraidas: 0, tipoOk: 0, claveOk: 0, conClave: 0, mal: 0, ok: 0, sinVerificar: 0 }

  console.log(real ? `REAL · tope USD ${maxUsd}` : 'EN SECO (IA simulada)')
  for (const [archivo, esperado] of Object.entries(esperadas)) {
    if (gastado >= maxUsd) {
      console.log(`Tope alcanzado (USD ${gastado.toFixed(3)}): se corta antes de ${archivo}.`)
      break
    }
    const buffer = readFileSync(join(carpeta, archivo))
    const mimeType = MIMES[archivo.split('.').pop() ?? ''] ?? ''
    const llamar = real
      ? llamadaDeExtraccion(modeloPara('extraer_preguntas').modelo)
      : async () => ({
          objeto: {
            preguntas: esperado.preguntas.map((e, i) => ({
              tipo: e.tipo, enunciado: `Pregunta ${i + 1}`, opciones: e.tipo === 'multiple_choice' ? ['a', 'b', 'c'] : null,
              indiceCorrecta: e.tipo === 'multiple_choice' ? (e.correcta as number) : null, verdadero: e.tipo === 'true_false' ? (e.correcta as boolean) : null,
              numero: e.tipo === 'numeric' ? (e.correcta as number) : null, tolerancia: null, respuestaModelo: null, rubrica: e.tipo === 'short_answer' ? 'criterios' : null, explicacion: null, tema: null,
            })),
          },
          usage: { inputTokens: 0, outputTokens: 0 },
        })
    const inicio = Date.now()
    const r = await leerExamen({ buffer, mimeType, temas, llamar, timeoutMs: 90_000 })
    const segundos = ((Date.now() - inicio) / 1000).toFixed(1)
    if (!r.ok) {
      lineas.push(`| ${archivo} | no se pudo leer (${r.motivo}) | | | | | ${segundos} |`)
      continue
    }
    if (real) gastado += estimateCostUsd(idModeloPara('extraer_preguntas'), r.usage?.inputTokens ?? 0, r.usage?.outputTokens ?? 0)
    const { candidatas, salteadas } = candidatasDe(r.salida, temas)
    const como = r.salida.preguntas.map((p, i) => ({ tipo: p.tipo, pregunta: candidatas.find((c) => c.numero === i + 1)?.pregunta ?? {}, revisar: candidatas.find((c) => c.numero === i + 1)?.revisar ?? [] }))
    const cmp = compararConEsperadas(como, esperado.preguntas)
    let ok = 0
    let mal = 0
    let sin = 0
    for (const c of candidatas) {
      if (real && gastado >= maxUsd) break
      const v = await verificarExtraida(c.pregunta, real ? { modelo: modeloPara('verificar_pregunta').modelo, timeoutMs: 30_000, alUso: ({ usage }) => { gastado += estimateCostUsd(idModeloPara('verificar_pregunta'), usage?.inputTokens ?? 0, usage?.outputTokens ?? 0) } } : { llamar: async ({ tarea }) => ({ objeto: tarea === 'resolver' ? { respuesta: 'A', justificacion: '-' } : { sostiene: true, motivo: '-' } }) })
      if (v.estado === 'ok') ok++
      else if (v.estado === 'mal') {
        mal++
        // El motivo del verificador (una línea; sin el texto de la pregunta ni la clave).
        motivos.push(`${archivo} · pregunta ${c.numero} (${String(c.pregunta.type)}): ${String(v.motivo ?? 'sin motivo').replace(/\s+/g, ' ').slice(0, 160)}`)
      }
      else if (v.estado === 'sin_verificar') sin++
    }
    const conClave = esperado.preguntas.filter((e) => e.correcta !== null).length
    totales.esperadas += cmp.esperadas
    totales.extraidas += cmp.extraidas
    totales.tipoOk += cmp.tipoOk
    totales.claveOk += cmp.claveOk
    totales.conClave += conClave
    totales.ok += ok
    totales.mal += mal
    totales.sinVerificar += sin
    lineas.push(`| ${archivo} | ${cmp.extraidas} de ${cmp.esperadas} | ${cmp.tipoOk} | ${cmp.claveOk} de ${conClave} | ${salteadas.length} | ok ${ok} · mal ${mal} · sin verificar ${sin} | ${segundos} |`)
  }

  const informe = [
    `# Extraer preguntas de exámenes viejos · medición BB1 (${new Date().toISOString().slice(0, 10)})`,
    '',
    real ? `Real: extracción con ${idModeloPara('extraer_preguntas')}, verificación con ${idModeloPara('verificar_pregunta')}. Gasto estimado: USD ${gastado.toFixed(3)} (tope ${maxUsd}).` : 'En seco: IA simulada, sin gasto (prueba del script).',
    '',
    '| Examen | Extraídas | Tipo bien | Clave bien | Salteadas | Verificador | Segundos |',
    '|---|---|---|---|---|---|---|',
    ...lineas,
    '',
    ...(motivos.length > 0 ? ['Por qué el verificador dijo «mal»:', '', ...motivos.map((m) => `- ${m}`), ''] : []),
    `Total: ${totales.extraidas} extraídas de ${totales.esperadas} esperadas; tipo bien ${totales.tipoOk}; clave bien ${totales.claveOk} de ${totales.conClave}.`,
    '',
    'Los exámenes son ficticios (`qa-fixtures/bb1`, generados con `generar.mjs`); lo esperado está en `esperadas.json`. «Clave bien» no cuenta las que la IA dejó sin clave (quedan marcadas para revisar).',
  ].join('\n')
  const salida = resolve(arg('salida') ?? `docs/calidad/extraer-examenes-${new Date().toISOString().slice(0, 10)}${real ? '' : '-seco'}.md`)
  mkdirSync(dirname(salida), { recursive: true })
  writeFileSync(salida, informe + '\n')
  console.log(informe)
  console.log(`\nEscrito en ${salida}`)
}

if (/medir-extraer-examenes\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  })
}

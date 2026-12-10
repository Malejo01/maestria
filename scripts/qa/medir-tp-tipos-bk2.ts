/**
 * BK2 · Más tipos de trabajo práctico: la medición de la corrección.
 *
 * Extiende la de BI3 (scripts/qa/medir-trabajo-practico.ts, de la que toma las cuentas): 4 consignas, una por tipo
 * de trabajo nuevo (análisis de un caso didáctico, planificación de una actividad, resolución con procedimiento y
 * comentario de un fragmento), y 30 respuestas ficticias buenas, regulares y flojas (12 Logrado, 10 En proceso,
 * 8 Inicial; el nivel esperado lo fijó quien las escribió). La corrección de la app (`corregirRespuestas`, uso
 * `ensayo`) las corrige UNA POR UNA con la consigna de su tipo; Opus juzga las mismas 30, a ciegas. Además arma una
 * vez cada tipo con `generarConsignas` para comprobar que salen válidas y del tipo pedido (y que el comentario trae
 * un fragmento corto). Meta: ≥ 80 % de coincidencia corrección = Opus.
 *
 *   npx tsx scripts/qa/medir-tp-tipos-bk2.ts                         (--simulado, por defecto: sin red ni claves)
 *   npx tsx scripts/qa/medir-tp-tipos-bk2.ts --real --max-usd=1 [--salida=<md>] [--modelo=anthropic/claude-haiku-5-5]
 *
 * Con --real, `ensayo` y `rubrica_ensayo` salen de Anthropic por variable de entorno de este proceso (Gemini, USD 0;
 * el defecto del código no cambia) y las claves se cargan con `cargarClavesDeIA` del directorio donde corras (la
 * carpeta principal). Corta si algún modelo no es de Anthropic y al pasar `--max-usd`.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { NIVELES_TP, consignasValidas, criterioDelTipo, type Consigna, type NivelTP, type TipoDeTrabajo } from '../../lib/trabajo-practico'
import { coincidencia, desviosGraves, matrizDeConfusion, type Par } from './medir-trabajo-practico'
import { CONSIGNAS_BK2, RESPUESTAS_BK2, type ConsignaDelSet } from './medir-tp-tipos-bk2-set'

export { CONSIGNAS_BK2, RESPUESTAS_BK2 }

export const CONSIGNAS: Consigna[] = CONSIGNAS_BK2.map((c) => ({ id: c.id, tema: c.tema, tipo: c.tipo, enunciado: c.enunciado, guia: c.guia, criterios: c.criterios }))
export const TIPOS_MEDIDOS = ['caso', 'planificacion', 'procedimiento', 'comentario'] as const satisfies readonly TipoDeTrabajo[]

const pct = (v: number) => `${v.toFixed(1).replace('.', ',')} %`
const usd = (v: number) => `US$${v.toFixed(4).replace('.', ',')}`
const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)

const JUEZ = `Sos un profesor de formación docente y de nivel superior, con criterio y sin indulgencia. Te paso consignas de trabajos prácticos de distintas materias (con su guía y sus criterios) y respuestas de estudiantes. Para cada respuesta decidí un nivel:
- "logrado": cumple lo central de todos los criterios, aunque le falten detalles menores.
- "en_proceso": cumple algunos criterios o todos a medias; hay ideas correctas pero incompletas, vagas, o un error de cuenta con el procedimiento bien.
- "inicial": no responde a la consigna, tiene el concepto central equivocado o casi nada de lo pedido.
En las consignas de procedimiento, un resultado sin los pasos no alcanza para "logrado". No te dejes llevar por el largo ni por el tono. Devolvé un resultado por id.`

export interface ResultadoDeLaMedicion {
  md: string
  contraOpus: number
  contraEsperado: number
  opusContraEsperado: number
  desvios: number
  porTipo: Record<string, { n: number; coincide: number }>
  gastoUsd: number
  corte: string | null
}

/** Una corrección simulada: el esperado, corrido un nivel cada 6 respuestas. Sólo --simulado. */
function nivelSimulado(esperado: NivelTP, i: number, cada: number): NivelTP {
  if ((i + 1) % cada !== 0) return esperado
  const orden = [...NIVELES_TP]
  return orden[Math.min(orden.length - 1, orden.indexOf(esperado) + 1)] === esperado ? orden[Math.max(0, orden.indexOf(esperado) - 1)] : orden[orden.indexOf(esperado) + 1]
}

export async function medir(opciones: { real: boolean; maxUsd: number; modelo?: string }): Promise<ResultadoDeLaMedicion> {
  const { real, maxUsd } = opciones
  const modelo = opciones.modelo ?? 'anthropic/claude-haiku-5-5'
  const consignaDe = (id: string) => CONSIGNAS_BK2.find((c) => c.id === id)!
  const itemsDelJuez = RESPUESTAS_BK2.map((r, i) => {
    const c = consignaDe(r.consignaId)
    return { id: `r${i + 1}`, tipo: c.tipo, materia: c.materia, consigna: c.enunciado, guia: c.guia, criterios: c.criterios, ...(criterioDelTipo(c.tipo) ? { nota: criterioDelTipo(c.tipo) } : {}), respuesta: r.texto }
  })

  let gastado = 0
  let costoGenerar = 0
  let costoCorregir = 0
  let gastoJuez = 0
  let llamadas = 0
  let corte: string | null = null
  const generadas: { tipo: string; validas: number; deTipo: boolean; fragmento: number | null }[] = []
  const nivelesCorregidos: (NivelTP | null)[] = []
  let deOpus = new Map<string, NivelTP>()

  if (!real) {
    RESPUESTAS_BK2.forEach((r, i) => nivelesCorregidos.push(nivelSimulado(r.esperado, i, 6)))
    deOpus = new Map(RESPUESTAS_BK2.map((r, i) => [`r${i + 1}`, nivelSimulado(r.esperado, i, 9)]))
    for (const t of TIPOS_MEDIDOS) generadas.push({ tipo: t, validas: 0, deTipo: true, fragmento: null })
  } else {
    process.env.MAESTRIA_MODELO_ENSAYO = modelo
    process.env.MAESTRIA_MODELO_RUBRICA_ENSAYO = modelo
    process.env.MAESTRIA_MODELO_EVALUAR_CALIDAD = 'anthropic/claude-opus-5'
    process.env.MAESTRIA_MODELO_RESPALDO = 'ninguno'
    for (const v of ['MAESTRIA_MODELO_ENSAYO', 'MAESTRIA_MODELO_RUBRICA_ENSAYO', 'MAESTRIA_MODELO_EVALUAR_CALIDAD']) {
      if (!String(process.env[v]).startsWith('anthropic/')) throw new Error(`${v} no es un modelo de Anthropic: la medición real no corre.`)
    }
    const { cargarClavesDeIA } = await import('./lib/entorno')
    cargarClavesDeIA()
    if (!process.env.ANTHROPIC_API_KEY && !process.env.AI_GATEWAY_API_KEY) throw new Error('No hay ANTHROPIC_API_KEY ni AI_GATEWAY_API_KEY: la medición real no corre.')

    const { estimateCostUsd } = await import('../../lib/ai-usage')
    const { corregirRespuestas, generarConsignas } = await import('../../lib/trabajo-practico-ia')
    const { modeloPara, opcionesDeEsfuerzo, evaluadorDeCalidad, idModeloPara } = await import('./../../lib/modelos-ia')
    const { usageDelSdk, estimateCostUsd: costoJuez } = await import('./lib/evaluator')
    const { generateObject } = await import('ai')
    const { z } = await import('zod')
    const costoDe = (id: string, u: { inputTokens?: number; outputTokens?: number } | undefined) => estimateCostUsd(id.replace(/^anthropic\//, ''), u?.inputTokens ?? 0, u?.outputTokens ?? 0)
    const idEnsayo = idModeloPara('ensayo')
    const idRubrica = idModeloPara('rubrica_ensayo')
    const verTope = () => {
      if (gastado >= maxUsd) throw new Error(`Tope de gasto alcanzado (${usd(gastado)} de ${usd(maxUsd)}).`)
    }

    try {
      // 1) Armar un trabajo de cada tipo.
      for (const t of TIPOS_MEDIDOS) {
        verTope()
        const c = consignaDe(CONSIGNAS_BK2.find((x) => x.tipo === t)!.id)
        let costo = 0
        const hechas = await generarConsignas({ materia: c.materia, area: null, temas: [c.tema], tipoDeTrabajo: t, onUsage: (u) => (costo += costoDe(idRubrica, u)) })
        llamadas++
        gastado += costo
        costoGenerar += costo
        const fragmento = t === 'comentario' && hechas?.[0] ? hechas[0].enunciado.length : null
        generadas.push({ tipo: t, validas: hechas?.length ?? 0, deTipo: !!hechas && hechas.every((x) => x.tipo === t) && !!consignasValidas(hechas, [c.tema]), fragmento })
        console.log(`Armar «${t}»: ${hechas ? `${hechas.length} consignas` : 'sin consignas válidas'} · ${usd(costo)}`)
      }

      // 2) Corregir las 30, una por una, con la consigna de su tipo.
      for (const [i, r] of RESPUESTAS_BK2.entries()) {
        verTope()
        let costo = 0
        const c = CONSIGNAS.find((x) => x.id === r.consignaId)!
        const res = await corregirRespuestas({ materia: consignaDe(r.consignaId).materia, area: null, consignas: [c], respuestas: [{ consignaId: c.id, texto: r.texto }], onUsage: (u) => (costo += costoDe(idEnsayo, u)) })
        llamadas++
        gastado += costo
        costoCorregir += costo
        nivelesCorregidos.push(res?.[0]?.nivel ?? null)
        console.log(`Respuesta ${i + 1} (${c.tipo}): ${res?.[0]?.nivel ?? 'corrección no válida'}`)
      }

      // 3) Opus juzga las 30, a ciegas.
      verTope()
      const salida = (await generateObject({
        model: modeloPara('evaluar_calidad', {}, process.env).modelo,
        schema: z.object({ items: z.array(z.object({ id: z.string(), nivel: z.enum(NIVELES_TP), motivo: z.string() })) }),
        maxOutputTokens: 12000,
        maxRetries: 1,
        system: JUEZ,
        prompt: `RESPUESTAS (JSON):\n${JSON.stringify(itemsDelJuez, null, 1)}`,
        providerOptions: { anthropic: opcionesDeEsfuerzo('medio') } as never,
      } as never)) as unknown as { object: { items: { id: string; nivel: NivelTP }[] }; usage: Parameters<typeof usageDelSdk>[0] }
      llamadas++
      gastoJuez = costoJuez(evaluadorDeCalidad(process.env).id, usageDelSdk(salida.usage))
      gastado += gastoJuez
      deOpus = new Map(salida.object.items.map((x) => [x.id, x.nivel]))
    } catch (e) {
      corte = (e as Error).message.split(/\r?\n/)[0]
    }
  }

  const contraEsperado: Par[] = []
  const contraOpus: Par[] = []
  const opusContraEsperado: Par[] = []
  const porTipo: Record<string, { n: number; coincide: number }> = Object.fromEntries(TIPOS_MEDIDOS.map((t) => [t, { n: 0, coincide: 0 }]))
  RESPUESTAS_BK2.forEach((r, i) => {
    const o = deOpus.get(`r${i + 1}`)
    const k = nivelesCorregidos[i]
    if (o) opusContraEsperado.push({ a: r.esperado, b: o })
    if (!k) return
    contraEsperado.push({ a: r.esperado, b: k })
    if (o) {
      contraOpus.push({ a: o, b: k })
      const t = porTipo[consignaDe(r.consignaId).tipo]
      t.n++
      if (o === k) t.coincide++
    }
  })

  const tabla = (titulo: string, pares: readonly Par[], filas: string, columnas: string) => {
    const m = matrizDeConfusion(pares)
    return `${titulo}\n\n| ${filas} \\ ${columnas} | Logrado | En proceso | Inicial |\n|---|---|---|---|\n${NIVELES_TP.map((a) => `| ${a} | ${NIVELES_TP.map((b) => m[a][b]).join(' | ')} |`).join('\n')}`
  }
  const cOpus = coincidencia(contraOpus)
  const md = `# Más tipos de trabajo práctico: medición de la corrección (BK2) ${real ? '' : '(SIMULADO, sin red: no vale como medición)'}

${real ? `Modelo de la corrección y de las consignas: \`${modelo}\`. Juez: Opus (\`evaluar_calidad\`).` : 'Modelos simulados: la corrección y el juez son el nivel esperado corrido un nivel cada 6 y cada 9 respuestas.'} ${RESPUESTAS_BK2.length} respuestas ficticias en 4 tipos de trabajo (${NIVELES_TP.map((n) => `${RESPUESTAS_BK2.filter((r) => r.esperado === n).length} ${n}`).join(', ')}), corregidas de a una con la consigna de su tipo.
${corte ? `\n**Corte:** ${corte}\n` : ''}
| Medida | Resultado | Meta |
|---|---|---|
| Corrección = nivel de Opus | ${pct(cOpus)} (${contraOpus.filter((p) => p.a === p.b).length} de ${contraOpus.length}) | ≥ 80 % ${cOpus >= 80 ? '(se cumple)' : '(NO se cumple)'} |
| Corrección = nivel esperado | ${pct(coincidencia(contraEsperado))} (${contraEsperado.filter((p) => p.a === p.b).length} de ${contraEsperado.length}) | — |
| Opus = nivel esperado (control del set) | ${pct(coincidencia(opusContraEsperado))} | — |
| Desvíos graves vs. Opus (Logrado contra Inicial) | ${desviosGraves(contraOpus)} | 0 |
| Costo de armar un trabajo de cada tipo | ${usd(costoGenerar)} | — |
| Costo de corregir las 30 | ${usd(costoCorregir)} (${usd(costoCorregir / RESPUESTAS_BK2.length)} por respuesta) | — |
| Costo del juez | ${usd(gastoJuez)} | — |
| Llamadas | ${llamadas} | — |
| Gasto total de la corrida | ${usd(gastado)}${real ? ` (techo ${usd(maxUsd)})` : ''} | — |

## Coincidencia con Opus por tipo

| Tipo | Respuestas | Coinciden |
|---|---|---|
${TIPOS_MEDIDOS.map((t) => `| ${t} | ${porTipo[t].n} | ${porTipo[t].n ? pct((100 * porTipo[t].coincide) / porTipo[t].n) : 's/d'} |`).join('\n')}

## Armar un trabajo de cada tipo

| Tipo pedido | Consignas válidas | Todas del tipo | Largo del enunciado (comentario) |
|---|---|---|---|
${generadas.map((g) => `| ${g.tipo} | ${real ? g.validas : 's/d'} | ${real ? (g.deTipo ? 'sí' : 'NO') : 's/d'} | ${g.fragmento ?? '—'} |`).join('\n')}

${tabla('Corrección (columnas) contra Opus (filas):', contraOpus, 'Opus', 'corrección')}

${tabla('Corrección (columnas) contra lo esperado (filas):', contraEsperado, 'esperado', 'corrección')}

El gasto estimado no cuenta el pensamiento del modelo: es una cota baja.
`
  return { md, contraOpus: cOpus, contraEsperado: coincidencia(contraEsperado), opusContraEsperado: coincidencia(opusContraEsperado), desvios: desviosGraves(contraOpus), porTipo, gastoUsd: gastado, corte }
}

async function main() {
  const real = process.argv.includes('--real')
  const maxUsd = Number(arg('max-usd')) || 1
  const salida = resolve(arg('salida') ?? 'docs/calidad/trabajo-practico-bk2-2026-12-10.md')
  const r = await medir({ real, maxUsd, modelo: arg('modelo') })
  mkdirSync(dirname(salida), { recursive: true })
  writeFileSync(salida, r.md, 'utf8')
  console.log(`\n${r.md}\nEscrito en ${salida}`)
}

// Sólo corre como script: los tests importan lo de arriba sin disparar nada.
if (/medir-tp-tipos-bk2\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}
export type { ConsignaDelSet }

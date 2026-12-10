/**
 * BN2 · Medición final del loop, en UNA corrida.
 *
 * Orquesta los medidores que ya existen (cada uno con su guardia: corta ANTES de la primera llamada si algún modelo no es de
 * Anthropic y al pasarse de su `--max-usd`) y junta sus cinco metas en un solo informe:
 *
 *   claves mal (< 2 %) y tiempos   medir-claves --fase=variantes --set-de=bn2: 50 preguntas NUEVAS (5 pedidos de 10, uno es la
 *                                  práctica del alumno con `soloVerificadas`), generación Haiku 5.5, verificador Sonnet 5.5, juez Opus.
 *   orientación de la materia (≤ 33 %)  scripts/medir-contexto.ts: 2 materias técnicas × 2 cuestionarios de 10.
 *   pistas que regalan (0)         medir-pistas-bj2: las 40 preguntas fijas de BJ2 (no las 50 nuevas; ver «Límites»).
 *   rúbrica = Opus (≥ 80 %)        medir-trabajo-practico (BI3, 20 respuestas) + medir-tp-tipos-bk2 (BK2, 30 respuestas).
 *
 *   npx tsx scripts/qa/medir-final-bn2.ts                                (en seco: IA simulada, no gasta, escribe *.simulado.md)
 *   npx tsx scripts/qa/medir-final-bn2.ts --real --env=staging           (gasta; tope --max-usd=3, por defecto 3)
 *
 * Opciones: --solo=claves,contexto,pistas,rubrica · --max-usd=<tope total; los topes de cada paso suman ≤ este valor> · --salida=<md>.
 * Gemini no entra en ningún paso (USD 0). No escribe en ninguna base.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

// ─── Lo que se importa en los tests (sin efectos) ────────────────────────────

export type IdDePaso = 'claves' | 'contexto' | 'pistas' | 'bi3' | 'bk2'

export interface Paso {
  id: IdDePaso
  /** Qué meta alimenta. */
  meta: string
  script: string
  /** Tope de gasto del paso (USD) y lo que costó la última vez que se midió real (USD), para estimar. */
  topeUsd: number
  ultimoCostoUsd: number
  /** Dónde queda su informe (en seco lleva `.simulado`). */
  salida: string
  args: string[]
}

const FECHA = '2026-12-10'
const conSimulado = (ruta: string, real: boolean) => (real ? ruta : ruta.replace(/\.md$/, '.simulado.md'))

/**
 * Los pasos y sus comandos. Los topes suman USD 2,80 (el de BN es 3); lo gastado la última vez que cada uno corrió real
 * suma ~USD 1,78 (claves 0,77 · contexto 0,30 · pistas 0,45 · BI3 0,09 · BK2 0,17).
 */
export function armarPasos(real: boolean): Paso[] {
  const r = (ruta: string) => conSimulado(ruta, real)
  const real_ = real ? ['--real'] : []
  const staging = real ? ['--env=staging'] : []
  const claves = `docs/calidad/final-bn2-claves-${FECHA}.md`
  // medir-claves y medir-contexto agregan `.simulado` solos cuando no es real: se les pasa siempre la ruta real.
  const contextoPropia = `docs/calidad/final-bn2-contexto-${FECHA}.md`
  return [
    {
      id: 'claves', meta: 'claves mal · tiempos', script: 'scripts/qa/medir-claves.ts', topeUsd: 1.1, ultimoCostoUsd: 0.77, salida: r(claves),
      args: ['--fase=variantes', '--set-de=bn2', '--variantes=sonnet', '--sin-base', ...real_, ...staging, '--max-usd=1.1', `--salida=${claves}`],
    },
    {
      id: 'contexto', meta: 'orientación de la materia', script: 'scripts/medir-contexto.ts', topeUsd: 0.5, ultimoCostoUsd: 0.3, salida: r(contextoPropia),
      args: ['--cuestionarios=2', ...real_, ...staging, '--max-usd=0.5', `--salida=${contextoPropia}`],
    },
    {
      id: 'pistas', meta: 'pistas que regalan · tiempo de la pista', script: 'scripts/qa/medir-pistas-bj2.ts', topeUsd: 0.6, ultimoCostoUsd: 0.45, salida: r(`docs/calidad/final-bn2-pistas-${FECHA}.md`),
      args: [...real_, '--max-usd=0.6', `--salida=${r(`docs/calidad/final-bn2-pistas-${FECHA}.md`)}`],
    },
    {
      id: 'bi3', meta: 'coincidencia de la rúbrica', script: 'scripts/qa/medir-trabajo-practico.ts', topeUsd: 0.2, ultimoCostoUsd: 0.09, salida: r(`docs/calidad/final-bn2-tp-bi3-${FECHA}.md`),
      args: [...real_, '--max-usd=0.2', `--salida=${r(`docs/calidad/final-bn2-tp-bi3-${FECHA}.md`)}`],
    },
    {
      id: 'bk2', meta: 'coincidencia de la rúbrica', script: 'scripts/qa/medir-tp-tipos-bk2.ts', topeUsd: 0.4, ultimoCostoUsd: 0.17, salida: r(`docs/calidad/final-bn2-tp-bk2-${FECHA}.md`),
      args: [...real_, '--max-usd=0.4', `--salida=${r(`docs/calidad/final-bn2-tp-bk2-${FECHA}.md`)}`],
    },
  ]
}

export const sumaDeTopes = (pasos: readonly Paso[]) => pasos.reduce((s, p) => s + p.topeUsd, 0)
export const sumaDeUltimosCostos = (pasos: readonly Paso[]) => pasos.reduce((s, p) => s + p.ultimoCostoUsd, 0)

/** «0,0» o «2.5» → número. */
const num = (t: string) => Number(t.replace(',', '.'))

export interface MetasClaves { llegaron: number; malPct: number; defectoPct: number; sinVerificar: number; primera: string; total: string }

/** De la tabla de `medir-claves` (primera fila de variante): llegaron, % de claves mal, tiempos. */
export function leerClaves(md: string): MetasClaves | null {
  for (const linea of md.split(/\r?\n/)) {
    const c = linea.split('|').map((x) => x.trim()).slice(1, -1)
    if (c.length < 11 || !/^\d+$/.test(c[1]) || !/^\d+$/.test(c[2])) continue
    const mal = c[3].match(/\(([\d.,]+) %\)/)
    const defecto = c[4].match(/\(([\d.,]+) %\)/)
    if (!mal || !defecto) continue
    return { llegaron: Number(c[2]), malPct: num(mal[1]), defectoPct: num(defecto[1]), sinVerificar: Number(c[7]), primera: c[8], total: c[9] }
  }
  return null
}

/** De `medir-contexto`: cuántas de las medidas usan la orientación según el juez. */
export function leerContexto(md: string): { usan: number; medidas: number; pct: number } | null {
  const m = md.match(/Preguntas medidas: (\d+)\. Usan la orientación \(juez\): (\d+)/)
  if (!m) return null
  const medidas = Number(m[1])
  const usan = Number(m[2])
  return { usan, medidas, pct: medidas ? (100 * usan) / medidas : 0 }
}

/** De `medir-pistas-bj2`: cuántas regalan, cuántas son específicas y el p90 (de la columna «Nueva»). */
export function leerPistas(md: string): { regalan: number; de: number; especificasPct: number | null; p90: string } | null {
  const reg = md.match(/\| Regalan \(juez, si \+ rodeo\) \| (\d+) de (\d+) \(/)
  if (!reg) return null
  const esp = md.match(/\| Específicas de su pregunta \(juez\) \| \d+ de \d+ \(([\d.,]+) %\)/)
  const p90 = md.match(/\| p90 de tiempo \| ([\d.,]+ s)/)
  return { regalan: Number(reg[1]), de: Number(reg[2]), especificasPct: esp ? num(esp[1]) : null, p90: p90?.[1] ?? 's/d' }
}

/** De BI3 o BK2: «Corrección = nivel de Opus | 90,0 % (27 de 30)». */
export function leerRubrica(md: string): { coinciden: number; de: number } | null {
  const m = md.match(/Corrección = nivel de Opus \| [\d.,]+ % \((\d+) de (\d+)\)/)
  return m ? { coinciden: Number(m[1]), de: Number(m[2]) } : null
}

/** El gasto que declara cada informe (acepta coma o punto decimal). */
export function leerGasto(md: string): number | null {
  const m = md.match(/(?:Gasto estimado|Gasto total de la corrida)[:| ]+US\$(\d+[.,]\d+)/) ?? md.match(/Costo estimado por tokens[^:]*: US\$(\d+[.,]\d+)/)
  return m ? num(m[1]) : null
}

export interface Meta { nombre: string; meta: string; valor: string; cumple: boolean | null }

const pct1 = (v: number) => `${v.toFixed(1).replace('.', ',')} %`

/** Las metas de BN con su veredicto. `null` = no se pudo medir (falta el informe o no se encontró el dato). */
export function juzgarMetas(i: {
  claves: MetasClaves | null
  contexto: { usan: number; medidas: number; pct: number } | null
  pistas: { regalan: number; de: number; especificasPct: number | null; p90: string } | null
  rubricas: ({ coinciden: number; de: number } | null)[]
}): Meta[] {
  const rub = i.rubricas.filter((x): x is { coinciden: number; de: number } => x !== null)
  const coinciden = rub.reduce((s, x) => s + x.coinciden, 0)
  const de = rub.reduce((s, x) => s + x.de, 0)
  return [
    { nombre: 'Claves mal', meta: '< 2 %', valor: i.claves ? `${pct1(i.claves.malPct)} de ${i.claves.llegaron} preguntas` : 'sin medir', cumple: i.claves ? i.claves.malPct < 2 : null },
    { nombre: 'Orientación de la materia', meta: '≤ 33 %', valor: i.contexto ? `${pct1(i.contexto.pct)} (${i.contexto.usan} de ${i.contexto.medidas})` : 'sin medir', cumple: i.contexto ? i.contexto.pct <= 33 : null },
    { nombre: 'Pistas que regalan', meta: '0', valor: i.pistas ? `${i.pistas.regalan} de ${i.pistas.de}` : 'sin medir', cumple: i.pistas ? i.pistas.regalan === 0 : null },
    { nombre: 'Rúbrica = Opus', meta: '≥ 80 %', valor: de ? `${pct1((100 * coinciden) / de)} (${coinciden} de ${de})` : 'sin medir', cumple: de ? (100 * coinciden) / de >= 80 : null },
    { nombre: 'Tiempos', meta: 'informativo', valor: i.claves ? `primera pregunta ${i.claves.primera} · total ${i.claves.total} (p50 / p90)${i.pistas ? ` · pista p90 ${i.pistas.p90}` : ''}` : 'sin medir', cumple: null },
  ]
}

export function informeFinal(i: { real: boolean; metas: Meta[]; pasos: { paso: Paso; gasto: number | null; ok: boolean }[]; maxUsd: number }): string {
  const veredicto = (c: boolean | null) => (c === null ? '—' : c ? 'se cumple' : 'NO se cumple')
  const gastado = i.pasos.reduce((s, p) => s + (p.gasto ?? 0), 0)
  return [
    `# Medición final del loop (BN2)${i.real ? '' : ' · SIMULADO'}`,
    '',
    i.real ? `Corrida real contra staging, modelos de Anthropic. Gasto declarado por los informes: US$${gastado.toFixed(2).replace('.', ',')} (tope US$${i.maxUsd.toFixed(2).replace('.', ',')}).` : '**EN SECO**: IA simulada, sólo prueba el armado; no sirve para decidir.',
    '',
    '| Meta | Objetivo | Resultado | Veredicto |',
    '|---|---|---|---|',
    ...i.metas.map((m) => `| ${m.nombre} | ${m.meta} | ${m.valor} | ${veredicto(m.cumple)} |`),
    '',
    '## Pasos',
    '',
    '| Paso | Meta | Informe | Gasto | Salió bien |',
    '|---|---|---|---|---|',
    ...i.pasos.map(({ paso, gasto, ok }) => `| ${paso.id} | ${paso.meta} | \`${paso.salida}\` | ${gasto === null ? '—' : `US$${gasto.toFixed(4).replace('.', ',')}`} | ${ok ? 'sí' : 'NO'} |`),
    '',
    '## Límites',
    '',
    '- Las **pistas** se miden sobre las 40 preguntas fijas de BJ2, no sobre las 50 nuevas: el medidor no toma preguntas de afuera. La meta de 0 no se cumplía en BJ2 (2 de 40).',
    '- La **orientación** se mide con sus propios pedidos (dos materias técnicas con orientación declarada), no sobre las 50 de claves: sólo ahí el juez puede decir si la orientación entra.',
    '- La **rúbrica** suma BI3 (20 respuestas, 5 trabajos) y BK2 (30 respuestas, 4 tipos): son respuestas ficticias con nivel esperado, no trabajos de alumnos.',
    '- El gasto es por tokens (no ve el pensamiento): es un piso. La práctica del alumno va dentro del paso de claves (pedido `alumno: true`, con `soloVerificadas`).',
    '',
  ].join('\n')
}

// ─── El script ───────────────────────────────────────────────────────────────

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)

function main() {
  const real = process.argv.includes('--real')
  const maxUsd = Number(arg('max-usd') ?? '3')
  const solo = arg('solo')?.split(',').map((x) => x.trim())
  const todos = armarPasos(real)
  const elegidos = todos.filter((p) => !solo || solo.includes(p.id) || (p.id === 'bi3' || p.id === 'bk2' ? solo.includes('rubrica') : false))
  if (real) {
    if (!process.argv.includes('--env=staging')) throw new Error('Lo real sólo corre contra staging: agregá --env=staging.')
    if (sumaDeTopes(elegidos) > maxUsd + 1e-9) throw new Error(`Los topes de los pasos suman US$${sumaDeTopes(elegidos).toFixed(2)}, más que --max-usd=${maxUsd}.`)
  }
  console.log(`${real ? 'REAL' : 'EN SECO (IA simulada)'} · ${elegidos.length} pasos · topes US$${sumaDeTopes(elegidos).toFixed(2)} · último costo real US$${sumaDeUltimosCostos(elegidos).toFixed(2)}`)
  const resultados = elegidos.map((paso) => {
    // --env=staging sólo lo entienden los pasos con base; los demás lo ignoran (no lo reciben).
    const args = paso.args.filter((a) => !(paso.id !== 'claves' && paso.id !== 'contexto' && a.startsWith('--env=')))
    console.log(`\n── ${paso.id} · npx tsx ${paso.script} ${args.join(' ')}`)
    const r = spawnSync('npx', ['tsx', paso.script, ...args], { stdio: 'inherit', shell: true, env: process.env })
    const md = existsSync(resolve(paso.salida)) ? readFileSync(resolve(paso.salida), 'utf8') : ''
    return { paso, ok: r.status === 0, md, gasto: leerGasto(md) }
  })
  const de = (id: IdDePaso) => resultados.find((x) => x.paso.id === id)?.md ?? ''
  const metas = juzgarMetas({ claves: leerClaves(de('claves')), contexto: leerContexto(de('contexto')), pistas: leerPistas(de('pistas')), rubricas: [leerRubrica(de('bi3')), leerRubrica(de('bk2'))] })
  const salida = resolve(arg('salida') ?? conSimulado(`docs/calidad/final-bn2-${FECHA}.md`, real))
  const texto = informeFinal({ real, metas, pasos: resultados.map(({ paso, gasto, ok }) => ({ paso, gasto, ok })), maxUsd })
  mkdirSync(dirname(salida), { recursive: true })
  writeFileSync(salida, texto, 'utf8')
  console.log(`\n${texto}\nInforme en ${salida}`)
  if (resultados.some((x) => !x.ok)) process.exit(1)
}

// Sólo corre como script: los tests importan lo de arriba sin disparar nada.
if (/medir-final-bn2\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  try {
    main()
  } catch (e) {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  }
}

/**
 * COM2h · El resumen de la medición del costo por alumno gratis. SOLO LECTURA (`resolveDbTarget({ destructive: false })`): ni escribe en la base
 * ni llama a ninguna IA. Imprime markdown listo para pegar en `docs/calidad/com2-costo-por-alumno-2026-12-22.md`.
 *
 *   npx tsx scripts/qa/com2h-resumen.ts --env=staging [--dir=<carpeta de los JSON>] [--salida=<archivo.md>]
 *
 * Lee los JSON que dejó `e2e/com2h-medir-costo.spec.ts` (por defecto, la carpeta `com2h` del scratchpad) y `ai_usage_log` por `user_id`.
 * Hay que correrlo ANTES de `com2h-limpiar.ts`: el borrado de los invitados arrastra su `ai_usage_log`.
 *
 * La regla es la del plan (no se cambia): con A = 30, después <= 25 % de antes y lo directo <= 10 % de antes. Acá se pide, además, que valga
 * en cada materia y en el promedio de las dos; si una falla, el veredicto es «no pasa» y se dice cuál.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { resolveDbTarget, type Sql } from '../lib/db-target'
import {
  alumnosDeLosRegistros, calcular, mediana, porcentaje, PROGRAMAS, promedio, REGLA, sesionCuenta, sesionesFaltantes, TOPES_USD, TOPE_DEL_BANCO_USD, TOPE_TOTAL_USD, usd,
  type BancoDeMateria, type Fase, type RegistroDeSesion, type Resultado, type Slug,
} from './com2h-medicion'

const CARPETA_POR_DEFECTO = 'C:\\Users\\lizar\\AppData\\Local\\Temp\\claude\\s\\033341568393\\scratchpad\\com2h'

export interface LoteDelBanco {
  slug: Slug
  id: number
  estado: string
  unidad_clave: string | null
  gastado_usd: number
  /** Lo que `ai_usage_log` anotó (`endpoint = 'banco_programa'`) en la ventana del lote: el cruce. */
  usd_log: number
  preguntas_nuevas: number
  descartadas: number
}

export function leerRegistros(dir: string): RegistroDeSesion[] {
  return readdirSync(dir)
    .filter((a) => a.endsWith('.json'))
    .map((a) => JSON.parse(readFileSync(join(dir, a), 'utf8')) as RegistroDeSesion)
    .filter((r) => r && r.user_id && r.fase && r.sesion)
}

/** El banco por materia: la suma de sus lotes (`gastado_usd`). */
export function bancosDeLosLotes(lotes: readonly LoteDelBanco[]): BancoDeMateria[] {
  return PROGRAMAS.map((p) => {
    const l = lotes.filter((x) => x.slug === p.slug)
    return { slug: p.slug, usd: l.reduce((s, x) => s + x.gastado_usd, 0), lotes: l.length, preguntasNuevas: l.reduce((s, x) => s + x.preguntas_nuevas, 0), descartadas: l.reduce((s, x) => s + x.descartadas, 0) }
  })
}

const f = (n: number) => usd(n)
const ms = (n: number | null) => (n === null ? 'n/d' : `${(n / 1000).toFixed(1).replace('.', ',')} s`)

const tabla = (cabeza: string[], filas: string[][]) => [`| ${cabeza.join(' | ')} |`, `| ${cabeza.map(() => '---').join(' | ')} |`, ...filas.map((r) => `| ${r.join(' | ')} |`)].join('\n')

export interface DatosDelResumen {
  registros: readonly RegistroDeSesion[]
  usdDeLaBase: ReadonlyMap<string, number>
  lotes: readonly LoteDelBanco[]
  reposicion: { preguntasSumadas: number | null }
  stockPorPrograma: Readonly<Record<string, number | null>>
  filasDeGoogle: number
}

export function informeMarkdown(d: DatosDelResumen, r: Resultado = calcularDe(d)): string {
  const { alumnos, sinBase } = alumnosDeLosRegistros(d.registros, d.usdDeLaBase)
  const intensos = alumnos.filter((a) => a.fase === 'intenso')
  const L: string[] = []
  const veredicto = r.veredicto === 'pasa' ? 'PASA' : r.veredicto === 'no_pasa' ? 'NO PASA' : 'SIN DATOS SUFICIENTES'
  L.push(`## Veredicto: ${veredicto}`)
  L.push('')
  L.push(
    `La regla se escribió antes de medir y no se cambia: con A = ${REGLA.aDeLaRegla}, después <= ${REGLA.maximoTotalPct} % de antes y lo directo de después <= ${REGLA.maximoDirectoPct} % de antes. ` +
      'Acá se pide que valga en el promedio de las dos materias y en cada una.',
  )
  L.push('')
  const g = r.veredictoGlobal
  L.push(`- Promedio de las dos materias: después = ${porcentaje(g.totalPct)} de antes (tope ${REGLA.maximoTotalPct} %), directo = ${porcentaje(g.directoPct)} (tope ${REGLA.maximoDirectoPct} %) → ${g.veredicto}.`)
  for (const fila of r.filas) {
    const v = r.veredictoPorMateria[fila.slug]
    L.push(`- ${fila.nombre}: después = ${porcentaje(v.totalPct)}, directo = ${porcentaje(v.directoPct)} → ${v.veredicto}.`)
  }
  if (r.veredicto === 'no_pasa') L.push('', 'Si no pasa, se informa y **no se ajusta nada en esta tanda**.')
  L.push('')

  L.push('## Costo por alumno gratis por materia por mes')
  L.push('')
  L.push('Costo de un alumno = suma de `estimated_cost_usd` de TODAS sus filas de `ai_usage_log` (generación, verificador, corrección y pista).')
  L.push('')
  L.push(
    tabla(
      ['Materia', 'Invitados antes', 'Antes', 'Invitados después', 'Directo (después)', 'Directo / antes', 'Banco (lotes)'],
      [...r.filas, r.global].map((x) => [x.nombre, String(x.nAntes), f(x.antes), String(x.nDespues), f(x.directo), porcentaje(x.pctDirecto), f(x.bancoUsd)]),
    ),
  )
  L.push('')
  for (const x of r.filas) {
    for (const [fase, parcial, excluidos, n] of [['antes', x.parcialAntes, x.excluidosAntes, x.nAntes], ['después', x.parcialDespues, x.excluidosDespues, x.nDespues]] as const) {
      if (parcial) L.push(`- ${x.nombre}, ${fase}: PARCIAL. Ningún invitado tiene todas sus sesiones; el costo es el de ${n} invitado(s) con las sesiones que hay y no vale para el veredicto.`)
      else if (excluidos) L.push(`- ${x.nombre}, ${fase}: ${excluidos} invitado(s) incompleto(s) quedan fuera del promedio; el costo es solo el de los ${n} completo(s).`)
    }
  }
  L.push('')
  L.push('Después = directo + banco ÷ A. En la fila del promedio, el banco es el promedio de las dos materias.')
  L.push('')
  L.push(
    tabla(
      ['Materia', ...REGLA.amortizaciones.flatMap((a) => [`A = ${a}: amortizado`, `A = ${a}: después`, `A = ${a}: % de antes`])],
      [...r.filas, r.global].map((x) => [x.nombre, ...x.porA.flatMap((c) => [f(c.amortizado), f(c.despues), porcentaje(c.pctDeAntes)])]),
    ),
  )
  L.push('')

  const deAntes = alumnos.filter((a) => a.fase === 'antes').map((a) => a.usd)
  if (deAntes.length > 0) L.push(`Antes, entre invitados (n = ${deAntes.length}): mediana ${f(mediana(deAntes))}, máximo ${f(Math.max(...deAntes))}. Lo esperado era 0,13 de mediana y 0,22 de p90.`, '')

  L.push('## El banco')
  L.push('')
  if (d.lotes.length === 0) {
    L.push('No hay lotes en `banco_programa_lotes` (¿sin la 080, o sin armar?).')
  } else {
    L.push(
      tabla(
        ['Materia', 'Lote', 'Unidad', 'Estado', 'gastado_usd', 'ai_usage_log (cruce)', 'Preguntas nuevas', 'Descartadas'],
        d.lotes.map((l) => [PROGRAMAS.find((p) => p.slug === l.slug)?.nombre ?? l.slug, String(l.id), l.unidad_clave ?? 'todas', l.estado, f(l.gastado_usd), f(l.usd_log), String(l.preguntas_nuevas), String(l.descartadas)]),
      ),
    )
    const totalLotes = d.lotes.reduce((s, l) => s + l.gastado_usd, 0)
    const totalLog = d.lotes.reduce((s, l) => s + l.usd_log, 0)
    const desvio = totalLotes > 0 ? (Math.abs(totalLotes - totalLog) / totalLotes) * 100 : 0
    L.push('')
    L.push(`Total del banco: ${f(totalLotes)} en los lotes y ${f(totalLog)} en \`ai_usage_log\` (tope ${f(TOPE_DEL_BANCO_USD)}). ${desvio > 10 ? `ATENCIÓN: difieren ${porcentaje(desvio)}; el cruce es por la ventana de tiempo del lote y los lotes se pisaron o falta una fila.` : `Diferencia ${porcentaje(desvio)}.`}`)
    L.push('Descartadas por lote: la tabla solo guarda el total; el desglose «mal», dedup y BW0 sale de la salida de `armar-banco-del-programa.ts` y se anota aparte.')
  }
  L.push('')
  L.push(`Stock activo del banco: ${PROGRAMAS.map((p) => `${p.nombre} ${d.stockPorPrograma[p.slug] ?? 'n/d'}`).join(' · ')}.`)
  L.push('')

  L.push('## La reposición (el invitado «intenso»)')
  L.push('')
  if (intensos.length === 0) {
    L.push('No hay invitado intenso en los JSON.')
  } else {
    const regs = d.registros.filter((x) => x.fase === 'intenso')
    const origenes = regs.map((x) => `${x.sesion}: ${x.origen}`).join(' · ')
    L.push(`Costó ${f(intensos.reduce((s, a) => s + a.usd, 0))} en ${regs.length} práctica(s) de un solo tema (${origenes}) y sumó ${d.reposicion.preguntasSumadas ?? 'n/d'} pregunta(s) al banco por reposición.`)
  }
  L.push('')

  L.push('## Tiempo hasta la primera pregunta')
  L.push('')
  const filasTiempo: string[][] = []
  for (const fase of ['antes', 'despues', 'intenso'] as Fase[]) {
    for (const tipo of ['diagnostico', 'practica'] as const) {
      const regs = d.registros.filter((x) => x.fase === fase && x.ttfq_ms !== null && (tipo === 'diagnostico' ? x.sesion === 'diagnostico' : x.sesion !== 'diagnostico'))
      if (regs.length === 0) continue
      const t = regs.map((x) => x.ttfq_ms as number)
      const banco = regs.filter((x) => x.origen === 'banco').length
      filasTiempo.push([fase, tipo, String(regs.length), ms(promedio(t)), ms(mediana(t)), ms(Math.max(...t)), `${banco} del banco, ${regs.filter((x) => x.origen === 'ia').length} con IA, ${regs.filter((x) => x.origen === 'mixto').length} mixtas`])
    }
  }
  L.push(filasTiempo.length ? tabla(['Fase', 'Sesión', 'n', 'Promedio', 'Mediana', 'Máximo', 'Origen'], filasTiempo) : 'Sin tiempos.')
  L.push('')

  L.push('## Gasto contra los topes')
  L.push('')
  const gastoPorFase = (fase: Fase) => alumnos.filter((a) => a.fase === fase).reduce((s, a) => s + a.usd, 0)
  const totalDespues = gastoPorFase('despues') + gastoPorFase('intenso')
  const bancoTotal = d.lotes.reduce((s, l) => s + l.gastado_usd, 0)
  L.push(
    tabla(
      ['Parte', 'Gastado', 'Tope'],
      [
        ['Antes', f(gastoPorFase('antes')), f(TOPES_USD.antes)],
        ['Banco', f(bancoTotal), f(TOPE_DEL_BANCO_USD)],
        ['Después (con el intenso)', f(totalDespues), f(TOPES_USD.despues)],
        ['Total de COM2h', f(gastoPorFase('antes') + bancoTotal + totalDespues), f(TOPE_TOTAL_USD)],
      ],
    ),
  )
  L.push('')

  L.push('## Lo que hay que mirar')
  L.push('')
  const avisos: string[] = []
  if (d.filasDeGoogle > 0) avisos.push(`HAY ${d.filasDeGoogle} fila(s) de \`ai_usage_log\` con un modelo de Google: la medición NO vale (Gemini va en 0).`)
  if (sinBase.length > 0) avisos.push(`Sin filas en \`ai_usage_log\` para ${sinBase.length} invitado(s) (¿ya se limpiaron?): se usó la suma de sus JSON (${sinBase.join(', ')}).`)
  const faltan = sesionesFaltantes(d.registros)
  // El nombre `stg-com2h-…`, no el id: el informe va al repo, que es público.
  const nombreDe = (id: string) => d.registros.find((x) => x.user_id === id)?.nombre || id
  for (const [id, s] of Object.entries(faltan)) avisos.push(`Al invitado ${nombreDe(id)} le faltan sesiones: ${s.join(', ')}.`)
  for (const x of d.registros) {
    if (x.error && sesionCuenta(x)) avisos.push(`${x.fase} · ${x.materia} · ${x.sesion}: terminó con error («${x.error}») pero respondió ${x.preguntas_respondidas} pregunta(s) y costó ${f(x.usd)}: cuenta en el promedio, con esta nota.`)
    else if (x.error) avisos.push(`${x.fase} · ${x.materia} · ${x.sesion}: ${x.error}`)
    for (const n of x.notas) avisos.push(`${x.fase} · ${x.materia} · ${x.sesion}: ${n}`)
    if (x.preguntas_respondidas === 0 && !x.error && !x.notas.length) avisos.push(`${x.fase} · ${x.materia} · ${x.sesion}: no respondió ninguna pregunta.`)
  }
  L.push(avisos.length ? avisos.map((a) => `- ${a}`).join('\n') : '- Sin avisos.')
  L.push('')
  L.push('Quedan para qa, a mano: las claves de 20 preguntas del banco al azar contra su explicación, y el desglose de descartadas por lote.')
  return L.join('\n')
}

export function calcularDe(d: DatosDelResumen): Resultado {
  const { alumnos } = alumnosDeLosRegistros(d.registros, d.usdDeLaBase)
  return calcular(alumnos, bancosDeLosLotes(d.lotes))
}

// ─── Lectura (solo SELECT) ───────────────────────────────────────────────────

async function leerBase(sql: Sql, registros: readonly RegistroDeSesion[]): Promise<Omit<DatosDelResumen, 'registros'>> {
  const ids = [...new Set(registros.map((r) => r.user_id))]
  const filas = ids.length
    ? ((await sql`SELECT user_id, COALESCE(SUM(estimated_cost_usd), 0)::float8 AS usd, COUNT(*)::int AS n, COUNT(*) FILTER (WHERE model ~* 'gemini|google')::int AS google FROM ai_usage_log WHERE user_id = ANY(${ids}) GROUP BY user_id`) as { user_id: string; usd: number; n: number; google: number }[])
    : []
  const usdDeLaBase = new Map(filas.map((x) => [x.user_id, Number(x.usd)]))
  const filasDeGoogle = filas.reduce((s, x) => s + Number(x.google), 0)

  const lotes = (await sql`
    SELECT pc.slug, l.id, l.estado, l.unidad_clave, l.gastado_usd::float8 AS gastado_usd, l.preguntas_nuevas, l.descartadas,
           COALESCE((SELECT SUM(a.estimated_cost_usd) FROM ai_usage_log a
                      WHERE a.endpoint = 'banco_programa' AND a.created_at >= l.empezado_el
                        AND a.created_at <= COALESCE(l.terminado_el, l.empezado_el + INTERVAL '2 hours') + INTERVAL '5 seconds'), 0)::float8 AS usd_log
    FROM banco_programa_lotes l JOIN programas_compartidos pc ON pc.id = l.programa_id
    WHERE pc.slug = ANY(${PROGRAMAS.map((p) => p.slug)})
    ORDER BY l.id
  `.catch(() => [])) as LoteDelBanco[]

  const stock = (await sql`
    SELECT pc.slug, COUNT(*)::int AS n FROM banco_programa_preguntas p JOIN programas_compartidos pc ON pc.id = p.programa_id
    WHERE p.estado = 'activa' AND pc.slug = ANY(${PROGRAMAS.map((p) => p.slug)}) GROUP BY pc.slug
  `.catch(() => [])) as { slug: string; n: number }[]

  const del = registros.filter((r) => r.fase === 'intenso')
  let preguntasSumadas: number | null = null
  if (del.length > 0) {
    const desde = del.map((r) => r.empezo).sort()[0]
    const hasta = del.map((r) => r.termino).sort().at(-1) as string
    const [rep] = (await sql`
      SELECT COUNT(*)::int AS n FROM banco_programa_preguntas
      WHERE origen = 'reposicion' AND creada_el >= ${desde}::timestamptz AND creada_el <= ${hasta}::timestamptz + INTERVAL '60 seconds'
    `.catch(() => [{ n: null }])) as { n: number | null }[]
    preguntasSumadas = rep?.n ?? null
  }
  return {
    usdDeLaBase,
    lotes: lotes.map((l) => ({ ...l, gastado_usd: Number(l.gastado_usd), usd_log: Number(l.usd_log), preguntas_nuevas: Number(l.preguntas_nuevas), descartadas: Number(l.descartadas) })),
    reposicion: { preguntasSumadas },
    stockPorPrograma: Object.fromEntries(PROGRAMAS.map((p) => [p.slug, stock.find((s) => s.slug === p.slug)?.n ?? null])),
    filasDeGoogle,
  }
}

const valorDe = (argv: string[], nombre: string) => argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3)

async function main() {
  const argv = process.argv.slice(2)
  if (valorDe(argv, 'env') !== 'staging') throw new Error('com2h-resumen solo corre contra staging: agregá --env=staging.')
  const dir = resolve(valorDe(argv, 'dir') ?? CARPETA_POR_DEFECTO)
  const registros = leerRegistros(dir)
  if (registros.length === 0) throw new Error(`No hay JSON de la medición en ${dir}.`)
  const target = await resolveDbTarget({ action: 'resumen de COM2h (solo lectura)', destructive: false })
  if (target.environment !== 'staging') throw new Error(`La base no es staging (${target.environment}). Abortado.`)
  const md = informeMarkdown({ registros, ...(await leerBase(target.sql, registros)) })
  const salida = valorDe(argv, 'salida')
  if (salida) {
    mkdirSync(dirname(resolve(salida)), { recursive: true })
    writeFileSync(resolve(salida), md)
    console.log(`Escrito en ${resolve(salida)}`)
  }
  console.log(md)
}

// Solo corre como script: los tests importan lo de arriba sin disparar nada.
if (/com2h-resumen\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}

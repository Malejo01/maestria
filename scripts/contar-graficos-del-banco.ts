/**
 * L63 · Cuántos gráficos guardados (banco del programa y cuestionarios) quedan mal con `lib/grafico.ts` tal como está.
 *
 *   npx tsx scripts/contar-graficos-del-banco.ts                    (staging)
 *   npx tsx scripts/contar-graficos-del-banco.ts --env=production   (producción: la corre Claude)
 *
 * SOLO LEE, en cualquier entorno: cada SELECT va en una transacción de solo lectura (`soloLectura`). Sin --env va a staging.
 * Imprime números agregados (los rótulos que se borrarían, solo en staging); nunca enunciados, ids ni datos de usuarios.
 */
import { aFormula, evaluarEn, limpiarGrafico } from '../lib/grafico'
import type { Sql } from './lib/db-target'
import { argumentosConEntorno, soloLectura } from './medir-banco-del-programa'

const CONOCIDAS = new Set(['x', 'sqrt', 'abs', 'round', 'floor', 'ceil', 'exp', 'log', 'log10', 'sin', 'cos', 'tan', 'min', 'max', 'pi'])
export const SIN_FUNCION_DESCONOCIDA = '(funciones conocidas: dominio o escritura)'

type Punto = { x?: unknown; y?: unknown; etiqueta?: unknown }

export interface Clasificacion {
  /** 1 · Por qué alguna expresión no se dibuja: las funciones que no conoce, o `SIN_FUNCION_DESCONOCIDA`. Vacío: se dibujan todas. */
  noSeDibuja: string[]
  /** 2 · Tiene algún punto sin rótulo, y alguno de esos con una coordenada no entera. */
  sinEtiqueta: boolean
  sinEtiquetaNoEntera: boolean
  /** 3 · Rótulos con una palabra que `limpiarGrafico` borra. */
  palabrasBorradas: string[]
}

function seDibuja(expresion: string, a: number, b: number): boolean {
  try {
    const f = aFormula(expresion)
    let definidos = 0
    for (let i = 0; i < 41; i++) if (evaluarEn(f, a + ((b - a) * i) / 40) !== null) definidos++
    return definidos >= 21
  } catch {
    return false
  }
}

/** ¿`limpiarGrafico` deja este rótulo? Se le pregunta a él: la regla vive en un solo lugar. */
const quedaElRotulo = (etiqueta: string) =>
  Boolean(limpiarGrafico({ expresiones: ['x'], dominio: [-1, 1], puntos: [{ x: 0, y: 0, etiqueta }] })?.puntos?.[0]?.etiqueta)

export function clasificarGrafico(crudo: unknown): Clasificacion {
  const g = (crudo ?? {}) as { expresiones?: unknown; dominio?: unknown; puntos?: unknown }
  const [a, b] = (Array.isArray(g.dominio) ? g.dominio : []).map(Number)
  const noSeDibuja = new Set<string>()
  for (const e of Array.isArray(g.expresiones) ? g.expresiones.map(String) : []) {
    if (seDibuja(e, a, b)) continue
    const raras = (e.toLowerCase().match(/\p{L}+[0-9]*/gu) ?? []).filter((p) => !CONOCIDAS.has(p))
    for (const r of raras.length ? raras : [SIN_FUNCION_DESCONOCIDA]) noSeDibuja.add(r)
  }
  const puntos = (Array.isArray(g.puntos) ? g.puntos : []) as Punto[]
  const rotulo = (p: Punto) => String(p?.etiqueta ?? '').trim()
  const sin = puntos.filter((p) => !rotulo(p))
  return {
    noSeDibuja: [...noSeDibuja],
    sinEtiqueta: sin.length > 0,
    sinEtiquetaNoEntera: sin.some((p) => !Number.isInteger(Number(p?.x)) || !Number.isInteger(Number(p?.y))),
    palabrasBorradas: puntos.map(rotulo).filter((r) => /\p{L}{3,}/u.test(r) && !quedaElRotulo(r)),
  }
}

export function resumir(graficos: readonly unknown[]) {
  const porFuncion: Record<string, number> = {}
  const palabras = new Set<string>()
  const r = { graficos: graficos.length, conExpresionQueNoSeDibuja: 0, conPuntosSinEtiqueta: 0, deEsosConCoordenadaNoEntera: 0, conPalabraQueSeBorra: 0 }
  for (const g of graficos) {
    const c = clasificarGrafico(g)
    if (c.noSeDibuja.length) r.conExpresionQueNoSeDibuja++
    for (const f of c.noSeDibuja) porFuncion[f] = (porFuncion[f] ?? 0) + 1
    if (c.sinEtiqueta) r.conPuntosSinEtiqueta++
    if (c.sinEtiquetaNoEntera) r.deEsosConCoordenadaNoEntera++
    if (c.palabrasBorradas.length) r.conPalabraQueSeBorra++
    for (const p of c.palabrasBorradas) palabras.add(p.slice(0, 40))
  }
  return { ...r, porFuncion, palabrasDistintas: [...palabras].sort() }
}

/** Sin la tabla (migración sin correr), null: no se corta la otra cuenta. */
async function leer(consulta: () => Promise<unknown>): Promise<unknown[] | null> {
  try {
    return ((await consulta()) as { grafico: unknown }[]).map((f) => f.grafico)
  } catch (error) {
    if ((error as { code?: string }).code === '42P01') return null
    throw error
  }
}

export async function contar(sql: Sql) {
  const banco = await leer(() => sql`SELECT pregunta -> 'grafico' AS grafico FROM banco_programa_preguntas WHERE jsonb_typeof(pregunta -> 'grafico') = 'object'`)
  const cuestionarios = await leer(() => sql`
    SELECT p -> 'grafico' AS grafico
    FROM teacher_quizzes q
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(q.questions) = 'array' THEN q.questions ELSE '[]'::jsonb END) AS p
    WHERE jsonb_typeof(p -> 'grafico') = 'object'
  `)
  return { bancoDelPrograma: banco && resumir(banco), cuestionarios: cuestionarios && resumir(cuestionarios) }
}

/** Los rótulos son texto libre: fuera de staging salen solo contados. */
export function paraImprimir(resultado: Awaited<ReturnType<typeof contar>>, entorno: string) {
  const uno = (r: Awaited<ReturnType<typeof contar>>['cuestionarios']) =>
    r && { ...r, palabrasDistintas: entorno === 'staging' ? r.palabrasDistintas : r.palabrasDistintas.length }
  return { bancoDelPrograma: uno(resultado.bancoDelPrograma), cuestionarios: uno(resultado.cuestionarios) }
}

async function main() {
  const { pedido } = argumentosConEntorno(process.argv.slice(2), process.env)
  // db-target lee la bandera de process.argv.
  if (!process.argv.some((a) => a.startsWith('--env='))) process.argv.push(`--env=${pedido}`)
  const { resolveDbTarget } = await import('./lib/db-target')
  const d = await resolveDbTarget({ action: 'contar gráficos guardados (solo lectura)', destructive: false })
  const entorno = d.isRealProduction ? 'production' : pedido
  console.log(JSON.stringify(paraImprimir(await contar(soloLectura(d.sql)), entorno), null, 2))
}

// Solo corre como script: el test importa lo de arriba sin disparar nada.
if (/contar-graficos-del-banco\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}

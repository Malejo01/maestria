/**
 * BL5 · Piezas puras de `scripts/qa/explain-consultas.ts`: los argumentos y el resumen de un plan de EXPLAIN.
 * Sin base de datos: se prueban en `explain-consultas.test.ts`.
 */

export type Modo = 'analyze' | 'solo-explain'

/** `analyze` corre las consultas de verdad (sólo SELECT) y exige staging; `--solo-explain` sólo planifica. */
export function leerModo(argv: readonly string[]): { modo: Modo; env: string | null } {
  const flag = argv.find((a) => a.startsWith('--env='))
  return { modo: argv.includes('--solo-explain') ? 'solo-explain' : 'analyze', env: flag ? flag.slice('--env='.length) : null }
}

/** Con ANALYZE, sólo `--env=staging`. Devuelve el motivo del rechazo, o null si puede correr. */
export function motivoDeRechazo(argv: readonly string[]): string | null {
  const { modo, env } = leerModo(argv)
  if (modo === 'analyze' && env !== 'staging') {
    return 'EXPLAIN ANALYZE ejecuta las consultas: sólo corre con --env=staging. Para producción usá --solo-explain (planifica sin ejecutar).'
  }
  return null
}

/** Sólo se explican lecturas: ninguna consulta de la lista puede escribir. */
export function esLectura(sentencia: string): boolean {
  const limpia = sentencia.replace(/--.*$/gm, '').trim().toUpperCase()
  if (!(limpia.startsWith('SELECT') || limpia.startsWith('WITH'))) return false
  return !/\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE)\b/.test(limpia)
}

export interface ResumenDePlan {
  /** Milisegundos; null en `--solo-explain`. */
  ejecucionMs: number | null
  planificacionMs: number | null
  /** Tablas leídas con Seq Scan, con las filas que devolvió el nodo (o estimó) y las descartadas por el filtro. */
  seqScans: { tabla: string; filas: number | null; descartadas: number | null }[]
  /** Los índices que el plan usa. */
  indices: string[]
  /** Bloques de memoria compartida leídos del disco / del caché, del nodo de arriba (sólo ANALYZE con BUFFERS). */
  leidos: number | null
  enCache: number | null
  /** Las líneas de nodo del plan, sin condiciones ni filtros (no llevan valores de nadie). */
  nodos: string[]
}

const numero = (s: string | undefined) => (s === undefined ? null : Number(s.replace(/,/g, '')))

/** Resume un EXPLAIN en texto. No guarda condiciones ni filtros: pueden llevar valores de la consulta. */
export function resumirPlan(lineas: readonly string[]): ResumenDePlan {
  const seqScans: ResumenDePlan['seqScans'] = []
  const indices = new Set<string>()
  const nodos: string[] = []
  let leidos: number | null = null
  let enCache: number | null = null
  let buffersTomados = false

  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i]
    const esNodo = /\(cost=/.test(l)
    if (esNodo) {
      nodos.push(l.replace(/\s*\(cost=[^)]*\)/, '').replace(/\s*\(actual[^)]*\)/, '').trimEnd())
      const seq = /Seq Scan on (\S+)/.exec(l)
      if (seq) {
        const real = /actual time=[\d.]+\.\.[\d.]+ rows=(\d+)/.exec(l)
        const estimado = /\(cost=[^)]*rows=(\d+)/.exec(l)
        // «Rows Removed by Filter» está en las líneas de abajo, antes del próximo nodo.
        let descartadas: number | null = null
        for (let j = i + 1; j < lineas.length && !/\(cost=/.test(lineas[j]); j++) {
          const r = /Rows Removed by Filter: (\d+)/.exec(lineas[j])
          if (r) descartadas = Number(r[1])
        }
        seqScans.push({ tabla: seq[1], filas: numero(real?.[1] ?? estimado?.[1]), descartadas })
      }
      const idx = /(?:Index(?: Only)? Scan|Bitmap Index Scan)(?: Backward)? using (\S+)/.exec(l) ?? /Bitmap Index Scan on (\S+)/.exec(l)
      if (idx) indices.add(idx[1])
    }
    // El primer «Buffers:» es el del nodo de arriba (el total).
    if (!buffersTomados) {
      const b = /^\s*Buffers: (.*)$/.exec(l)
      if (b) {
        buffersTomados = true
        enCache = numero(/shared hit=(\d+)/.exec(b[1])?.[1]) ?? 0
        leidos = numero(/read=(\d+)/.exec(b[1])?.[1]) ?? 0
      }
    }
  }
  return {
    ejecucionMs: numero(lineas.map((l) => /Execution Time: ([\d.,]+) ms/.exec(l)?.[1]).find(Boolean)),
    planificacionMs: numero(lineas.map((l) => /Planning Time: ([\d.,]+) ms/.exec(l)?.[1]).find(Boolean)),
    seqScans,
    indices: [...indices],
    leidos,
    enCache,
    nodos,
  }
}

/** Un seq scan «preocupa» si la tabla es grande (por `reltuples`) y el nodo descarta casi todo lo que lee. */
export const FILAS_DE_TABLA_GRANDE = 5000

export function esSeqScanPreocupante(s: ResumenDePlan['seqScans'][number], filasDeLaTabla: number | undefined): boolean {
  if ((filasDeLaTabla ?? 0) < FILAS_DE_TABLA_GRANDE) return false
  return s.descartadas === null || s.descartadas > (s.filas ?? 0)
}

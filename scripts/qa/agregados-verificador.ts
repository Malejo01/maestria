import { resolveDbTarget } from '../lib/db-target'
import { esSoloLectura } from '../../lib/topes-por-plan'

/**
 * CB0 · Agregados del verificador de claves, de las últimas N días (por defecto 14), SOLO LECTURA.
 *
 *   staging:  npx tsx scripts/qa/agregados-verificador.ts --env=staging
 *   opciones: --dias=14 (entre 1 y 90)  --json
 *
 * Qué mira: las filas de `ai_usage_log` con `endpoint = 'verificar_pregunta'` (una por llamada al modelo, la de ciegas
 * y la de coherencia), agrupadas por día (UTC) y por `status`.
 *
 * Cómo se ve una llamada VENCIDA hoy (lib/verificar-pregunta.ts, `intentar`): el plazo corta y se anota con
 * `ok: false` y SIN tokens, o sea `status = 'error'` con `output_tokens` y `estimated_cost_usd` en NULL. Por eso
 * «vencidas» es: `status = 'error' AND output_tokens IS NULL`. Una llamada que falla con tokens (corte por `length`)
 * es `error` con tokens y NO cuenta como vencida. Con este criterio una falla de red sin tokens también cuenta como
 * vencida: la tabla no las distingue, y lo decimos acá en vez de pretender más precisión.
 *
 * Garantías: una sola sentencia de lectura (`esSoloLectura` la verifica), dentro de una transacción `READ ONLY`.
 * Sólo agregados: ni ids, ni usuarios, ni contenido.
 */
export const CONSULTA_DE_VERIFICADOR = `
SELECT
  to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS dia,
  status,
  COUNT(*)::int AS llamadas,
  COUNT(*) FILTER (WHERE output_tokens IS NULL)::int AS sin_tokens_de_salida,
  ROUND(AVG(output_tokens))::int AS salida_promedio,
  COALESCE(SUM(estimated_cost_usd), 0)::float AS costo_usd
FROM ai_usage_log
WHERE endpoint = 'verificar_pregunta'
  AND created_at >= NOW() - ($1::int * INTERVAL '1 day')
GROUP BY 1, 2
ORDER BY 1 DESC, 2
`

export interface FilaDeVerificador {
  dia: string
  status: string
  llamadas: number
  sin_tokens_de_salida: number
  salida_promedio: number | null
  costo_usd: number
}

/** La tabla markdown del informe, con una fila de total al final. */
export function tablaMarkdown(filas: FilaDeVerificador[]): string {
  const usd = (n: number) => n.toFixed(4)
  const pct = (a: number, b: number) => (b > 0 ? `${((a / b) * 100).toFixed(1)} %` : '–')
  const encabezado = ['| Día | status | Llamadas | Sin tokens de salida (vencidas) | % vencidas | Tokens de salida (prom.) | Costo USD |', '|---|---|---:|---:|---:|---:|---:|']
  const cuerpo = filas.map((f) => `| ${f.dia} | ${f.status} | ${f.llamadas} | ${f.sin_tokens_de_salida} | ${pct(f.sin_tokens_de_salida, f.llamadas)} | ${f.salida_promedio ?? '–'} | ${usd(f.costo_usd)} |`)
  const llamadas = filas.reduce((a, f) => a + f.llamadas, 0)
  const vencidas = filas.reduce((a, f) => a + f.sin_tokens_de_salida, 0)
  const costo = filas.reduce((a, f) => a + f.costo_usd, 0)
  const conSalida = filas.filter((f) => f.salida_promedio != null && f.llamadas - f.sin_tokens_de_salida > 0)
  const pesos = conSalida.reduce((a, f) => a + (f.llamadas - f.sin_tokens_de_salida), 0)
  const promedio = pesos > 0 ? Math.round(conSalida.reduce((a, f) => a + (f.salida_promedio as number) * (f.llamadas - f.sin_tokens_de_salida), 0) / pesos) : null
  const total = `| **Total** | | **${llamadas}** | **${vencidas}** | **${pct(vencidas, llamadas)}** | ${promedio ?? '–'} | **${usd(costo)}** |`
  return [...encabezado, ...cuerpo, total].join('\n')
}

async function run() {
  const arg = process.argv.find((a) => a.startsWith('--dias='))
  const dias = arg ? Number(arg.slice('--dias='.length)) : 14
  if (!Number.isInteger(dias) || dias < 1 || dias > 90) throw new Error('--dias debe ser un entero entre 1 y 90.')
  if (!esSoloLectura(CONSULTA_DE_VERIFICADOR)) throw new Error('La consulta no es de sólo lectura. Me niego a ejecutarla.')

  const target = await resolveDbTarget({ action: 'lectura agregada del verificador de claves', destructive: false })
  const crudas = (await target.sql.transaction((txn) => [txn.query(CONSULTA_DE_VERIFICADOR, [dias])], { readOnly: true }))[0] as unknown as Record<string, unknown>[]
  const filas: FilaDeVerificador[] = crudas.map((r) => ({
    dia: String(r.dia),
    status: String(r.status),
    llamadas: Number(r.llamadas),
    sin_tokens_de_salida: Number(r.sin_tokens_de_salida),
    salida_promedio: r.salida_promedio == null ? null : Number(r.salida_promedio),
    costo_usd: Number(r.costo_usd),
  }))

  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ entorno: target.environment, dias, filas }, null, 2))
    return
  }
  console.log(`Entorno: ${target.environment} · ventana: ${dias} días · endpoint verificar_pregunta (una fila por llamada al modelo)\n`)
  console.log(filas.length > 0 ? tablaMarkdown(filas) : '(sin llamadas en la ventana)')
}

if (/agregados-verificador/.test(process.argv[1] ?? '')) {
  run().catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  })
}

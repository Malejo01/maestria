/**
 * F2 (LS240) · Cierra como `error` las filas `pending` viejas de `ai_usage_log`: llamadas a la IA que la plataforma cortó
 * (`maxDuration`, hoy 300 s como máximo) antes de que la app pudiera cerrar la fila.
 *
 *   npx tsx scripts/cerrar-pending-ai-usage.ts                     (staging, solo cuenta: no escribe)
 *   npx tsx scripts/cerrar-pending-ai-usage.ts --aplicar           (staging, cierra)
 *
 * Producción (lo corre Mauro; primero mirar, después escribir):
 *
 *   npx tsx scripts/cerrar-pending-ai-usage.ts --env=production --estimar
 *   npx tsx scripts/cerrar-pending-ai-usage.ts --env=production --aplicar
 *
 *   `--env=production` usa `.env.local`. Con `--aplicar`, `db-target` pide escribir el id del proyecto; sin terminal
 *   interactiva, hace falta `CONFIRM_PRODUCTION=<id del proyecto>`.
 *
 * Flags: `--estimar` (lo mismo que no pasar `--aplicar`), `--aplicar`, `--minutos=<n>` (por defecto 10, mínimo 10),
 * `--env=<staging|production>` (por defecto staging; `DB_TARGET` se ignora). Si el destino resulta ser producción y no se
 * pidió `--env=production`, se niega.
 *
 * Qué cambia y qué no:
 * - Solo `status`: `pending` → `error`. Los tokens y `estimated_cost_usd` quedan como están: el costo de esas llamadas no se
 *   midió y no se inventa. Correrlo de nuevo no hace nada sobre lo ya cerrado.
 * - El cupo de 24 h / 1 h NO cambia: `readUsageWindow` (`lib/ai-usage.ts`) cuenta todas las filas sin mirar `status`.
 *   El presupuesto diario tampoco: suma `estimated_cost_usd`, que no se toca.
 * - SÍ cambia el tope de cuestionarios del plan gratis: `lib/planes-server.ts` cuenta `status <> 'error'` en 30 días, así que
 *   una `pending` de `quiz_generation` cerrada deja de descontarle al docente.
 * - Los tableros que cuentan errores (`status = 'error'`) van a sumar estas filas. `/admin/salud` ya contaba como fallidas
 *   las `pending` de más de 10 minutos.
 */
import type { Sql } from './lib/db-target'

export const MINUTOS_MINIMOS = 10

export interface Argumentos {
  aplicar: boolean
  minutos: number
}

export interface FilaDelResumen {
  endpoint: string
  model: string
  filas: number
  mas_vieja: Date | string
  mas_nueva: Date | string
}

export function leerArgumentos(argv: string[]): Argumentos {
  let aplicar = false
  let estimar = false
  let minutos = MINUTOS_MINIMOS
  for (const arg of argv) {
    if (arg === '--aplicar') aplicar = true
    else if (arg === '--estimar') estimar = true
    else if (arg.startsWith('--minutos=')) {
      const crudo = arg.slice('--minutos='.length)
      minutos = Number(crudo)
      if (!/^\d+$/.test(crudo) || !Number.isSafeInteger(minutos) || minutos < MINUTOS_MINIMOS) {
        throw new Error(`--minutos tiene que ser un entero desde ${MINUTOS_MINIMOS}.`)
      }
    } else if (!arg.startsWith('--env=')) {
      throw new Error(`Argumento desconocido: ${arg}`)
    }
  }
  if (aplicar && estimar) throw new Error('No se puede pasar --estimar y --aplicar a la vez.')
  return { aplicar, minutos }
}

/** Sin `--env`, staging: se agrega el flag, que en `db-target` le gana a `DB_TARGET`. */
export function conEntornoPorDefecto(argv: string[]): string[] {
  return argv.some((a) => a.startsWith('--env=')) ? argv : [...argv, '--env=staging']
}

/** El primer `--env=`, que es el que lee `db-target`. */
export function entornoPedido(argv: string[]): string {
  return conEntornoPorDefecto(argv).find((a) => a.startsWith('--env='))!.slice('--env='.length)
}

export function negativaPorDestino(entorno: string, esProduccionReal: boolean): string | null {
  if (!esProduccionReal || entorno === 'production') return null
  return 'El destino es producción. Para correrlo ahí hay que pedirlo con --env=production.'
}

const total = (filas: FilaDelResumen[]) => filas.reduce((suma, f) => suma + f.filas, 0)

export function textoDelResumen(filas: FilaDelResumen[], minutos: number): string {
  if (filas.length === 0) return `No hay filas pending de más de ${minutos} minutos.`
  const iso = (ms: number) => new Date(ms).toISOString()
  const desde = iso(Math.min(...filas.map((f) => new Date(f.mas_vieja).getTime())))
  const hasta = iso(Math.max(...filas.map((f) => new Date(f.mas_nueva).getTime())))
  return [
    `${total(filas)} filas pending de más de ${minutos} minutos.`,
    `La más vieja: ${desde}`,
    `Rango: ${desde} a ${hasta}`,
    'Por bucket y modelo:',
    ...filas.map((f) => `  ${f.endpoint} · ${f.model}: ${f.filas}`),
  ].join('\n')
}

export async function ejecutar(sql: Sql, args: Argumentos, log: (linea: string) => void = console.log): Promise<void> {
  const filas = (await sql`
    SELECT endpoint, model, COUNT(*)::int AS filas, MIN(created_at) AS mas_vieja, MAX(created_at) AS mas_nueva
    FROM ai_usage_log
    WHERE status = 'pending' AND created_at < NOW() - make_interval(mins => ${args.minutos})
    GROUP BY endpoint, model
    ORDER BY filas DESC, endpoint, model
  `) as FilaDelResumen[]
  log(textoDelResumen(filas, args.minutos))

  if (!args.aplicar) {
    log('No se escribió nada. Para cerrarlas, correlo de nuevo con --aplicar.')
    return
  }
  if (filas.length === 0) return

  const cerradas = (await sql`
    UPDATE ai_usage_log
    SET status = 'error'
    WHERE status = 'pending' AND created_at < NOW() - make_interval(mins => ${args.minutos})
    RETURNING id
  `) as { id: number }[]
  log(`${cerradas.length} filas cerradas como error.`)
}

async function main() {
  const argv = process.argv.slice(2)
  const args = leerArgumentos(argv)
  const entorno = entornoPedido(argv)
  // `db-target` lee `process.argv`: ahí tiene que estar el `--env` por defecto.
  if (!argv.some((a) => a.startsWith('--env='))) process.argv.push(`--env=${entorno}`)

  const { resolveDbTarget } = await import('./lib/db-target')
  const target = await resolveDbTarget({
    action: `cerrar las filas pending de ai_usage_log de más de ${args.minutos} minutos`,
    // La confirmación de producción solo hace falta si se va a escribir, y solo si se la pidió.
    destructive: args.aplicar && entorno === 'production',
  })
  const negativa = negativaPorDestino(entorno, target.isRealProduction)
  if (negativa) throw new Error(negativa)

  await ejecutar(target.sql, args)
}

if (/cerrar-pending-ai-usage\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}

import { resolveDbTarget } from '../lib/db-target'
import {
  CONSULTA_DE_COSTOS, CONSULTA_DE_CUENTA, costosDeFilas, escenariosDeLosLinksDelPiloto, escenariosDelPiloto, esSoloLectura, topesDelCodigo, type FilaDeCosto,
} from '../../lib/capacidad-del-piloto'

/**
 * CX4 · Cuántos alumnos aguanta un día del piloto: SOLO LECTURA.
 *
 *   staging:  npx tsx scripts/qa/capacidad-del-piloto.ts --env=staging [--dias=30] [--pozo=6] [--json]
 *
 * Por defecto lee staging; sin `--env=staging` es producción y db-target pide el id del proyecto antes de tocar
 * nada (no se corre contra producción en esta tanda). `--pozo` es el pozo de invitados de producción (variable
 * de Vercel `AI_GUEST_DAILY_BUDGET_USD`); sin él se usa el del código.
 *
 * Garantías: dos sentencias que `esSoloLectura` acepta, en transacciones READ ONLY; solo agregados por endpoint y
 * modelo (sin ids de personas, nombres, mails ni prompts). Cuenta las filas de `ai_usage_log` antes y después
 * para mostrar que no cambió. No escribe archivos. CY3 suma el bloque `linksDelPiloto` (los topes del link del curso y de las
 * escrituras sin cuenta): salen de las reglas del código, sin leer nada nuevo.
 */
function entero(nombre: string, porDefecto: number, min: number, max: number): number {
  const arg = process.argv.find((a) => a.startsWith(`--${nombre}=`))
  if (!arg) return porDefecto
  const valor = Number(arg.slice(nombre.length + 3))
  if (!Number.isFinite(valor) || valor < min || valor > max) throw new Error(`--${nombre} debe ser un número entre ${min} y ${max}.`)
  return valor
}

async function run() {
  const dias = entero('dias', 30, 1, 90)
  const pozo = entero('pozo', topesDelCodigo().pozoInvitadosUsd, 0.01, 1000)
  const soloJson = process.argv.includes('--json')
  for (const consulta of [CONSULTA_DE_COSTOS, CONSULTA_DE_CUENTA]) {
    if (!esSoloLectura(consulta)) throw new Error('Una consulta no es de solo lectura. Me niego a ejecutarla.')
  }

  const target = await resolveDbTarget({ action: 'lectura agregada de costos de IA para la capacidad del piloto (solo lectura)', destructive: true })
  const contar = async () =>
    ((await target.sql.transaction((txn) => [txn.query(CONSULTA_DE_CUENTA)], { readOnly: true })) as unknown as [{ filas: number }[]])[0][0].filas
  const antes = await contar()
  const [filas] = (await target.sql.transaction((txn) => [txn.query(CONSULTA_DE_COSTOS, [dias])], { readOnly: true })) as unknown as [FilaDeCosto[]]
  const despues = await contar()

  const costos = costosDeFilas(filas)
  const topes = topesDelCodigo(pozo)
  const salida = {
    entorno: target.environment,
    generadoEl: new Date().toISOString(),
    dias,
    filasDeAiUsageLogAntes: antes,
    filasDeAiUsageLogDespues: despues,
    costosPorEndpoint: filas,
    costos,
    topes,
    escenarios: costos ? escenariosDelPiloto(costos, topes) : null,
    // CY3: los topes de los links. Puros: no leen nada de la base.
    linksDelPiloto: escenariosDeLosLinksDelPiloto(),
  }
  if (soloJson) {
    console.log(JSON.stringify(salida, null, 2))
    return
  }
  console.log(`entorno: ${target.environment} · ventana: ${dias} días · filas de ai_usage_log antes/después: ${antes}/${despues}`)
  if (filas.length > 0) console.table(filas)
  else console.log('ai_usage_log no tiene filas con costo en la ventana.')
  if (!costos) console.log('No hay llamadas de generación (endpoint "autodidacta") en la ventana: no hay escenarios.')
  console.log('\nJSON:')
  console.log(JSON.stringify(salida, null, 2))
}

run().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})

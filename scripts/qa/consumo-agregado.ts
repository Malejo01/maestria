import { resolveDbTarget } from '../lib/db-target'
import {
  CONSULTA_DE_CONSUMO, OTROS, aFilasDeConsumo, informeAgregado, esSoloLectura, type EstadisticaDeGrupo, type InformeAgregado,
} from '../../lib/topes-por-plan'

/**
 * BG1 · Consumo de IA, SOLO AGREGADOS, de las últimas 4 semanas (ai_usage_log × plan del docente).
 *
 *   staging:     npx tsx scripts/qa/consumo-agregado.ts --env=staging
 *   producción:  npx tsx scripts/qa/consumo-agregado.ts          (lee .env.local; no pide confirmación porque no escribe)
 *   opciones:    --dias=28 (por defecto; entre 1 y 90)  --json  (sólo el JSON)
 *
 * Garantías:
 *  - Sólo lectura: UNA sentencia SELECT (`esSoloLectura` la verifica y se niega si no lo es), dentro de una
 *    transacción `READ ONLY` de Postgres (aunque la consulta cambiara, la base la rechazaría).
 *  - Sólo agregados: la salida son percentiles por día y por semana, por plan y por uso. Nunca ids, emails,
 *    nombres ni contenido (la consulta ni lee name, email ni prompts). Un grupo con menos de 5 docentes se
 *    junta en «otros»; si «otros» sigue con menos de 5, se suprime.
 */
async function run() {
  const arg = process.argv.find((a) => a.startsWith('--dias='))
  const dias = arg ? Number(arg.slice('--dias='.length)) : 28
  if (!Number.isInteger(dias) || dias < 1 || dias > 90) throw new Error('--dias debe ser un entero entre 1 y 90.')
  const soloJson = process.argv.includes('--json')

  if (!esSoloLectura(CONSULTA_DE_CONSUMO)) throw new Error('La consulta no es de sólo lectura. Me niego a ejecutarla.')

  const target = await resolveDbTarget({ action: 'lectura agregada del consumo de IA', destructive: false })
  const filasCrudas = (await target.sql.transaction((txn) => [txn.query(CONSULTA_DE_CONSUMO, [dias])], { readOnly: true }))[0] as unknown as Parameters<typeof aFilasDeConsumo>[0]
  const informe = informeAgregado(aFilasDeConsumo(filasCrudas), dias)

  const salida = { entorno: target.environment, generadoEl: new Date().toISOString(), ...informe }
  if (soloJson) {
    console.log(JSON.stringify(salida, null, 2))
    return
  }
  console.log(`entorno: ${target.environment} · ventana: ${dias} días · docentes activos: ${informe.docentesActivos ?? 'menos de 5 (suprimido)'}`)
  imprimir('TOTAL', informe.total ? { todos: informe.total } : {})
  imprimir('POR PLAN', informe.porPlan.grupos, informe.porPlan.suprimidos)
  imprimir('POR USO', informe.porUso.grupos, informe.porUso.suprimidos)
  console.log('\nJSON:')
  console.log(JSON.stringify(salida, null, 2))
}

const usd = (n: number) => n.toFixed(4)

function imprimir(titulo: string, grupos: Record<string, EstadisticaDeGrupo>, suprimidos = 0) {
  console.log(`\n${titulo} (USD por docente; ${OTROS} = grupos de menos de 5 docentes juntos)`)
  const filas = Object.entries(grupos).map(([grupo, g]) => ({
    grupo, docentes: g.docentes, llamadas: g.llamadas, usd_total: usd(g.usdTotal),
    dia_p50: usd(g.porDia.p50), dia_p90: usd(g.porDia.p90), dia_p99: usd(g.porDia.p99),
    sem_p50: usd(g.porSemana.p50), sem_p90: usd(g.porSemana.p90), sem_p99: usd(g.porSemana.p99),
  }))
  if (filas.length > 0) console.table(filas)
  if (suprimidos > 0) console.log(`(un grupo con menos de 5 docentes suprimido)`)
}

export type { InformeAgregado }

run().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})

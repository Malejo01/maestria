/**
 * AQ6 · Limpia de staging los datos de prueba viejos (los de los e2e y las
 * recorridas de ux-ui), SOLO los que llevan un prefijo conocido
 * (scripts/qa/lib/limpiar-staging.ts). Nunca toca a los usuarios del seed base
 * (`stg-user-*`, `stg-demo-*`, `stg-v*`) ni nada sin prefijo.
 *
 *   npx tsx scripts/qa/limpiar-staging.ts --env=staging            (seco: sólo cuenta)
 *   npx tsx scripts/qa/limpiar-staging.ts --env=staging --borrar   (borra)
 *
 * Se niega a correr sin `--env=staging` y si la base no está marcada staging.
 */
import { resolveDbTarget } from '../lib/db-target'
import { exigirStaging, limpiar, opcionesDe } from './lib/limpiar-staging'

async function main() {
  exigirStaging(process.argv)
  const { borrar } = opcionesDe(process.argv)
  const target = await resolveDbTarget({ action: 'limpieza de datos de prueba en staging', destructive: borrar })
  if (target.environment !== 'staging') throw new Error(`La base no es staging (${target.environment}). Abortado.`)

  console.log(borrar ? '\nBORRANDO datos de prueba de staging…\n' : '\nModo seco (no borra nada). Agregá --borrar para hacerlo.\n')
  const resultados = await limpiar((texto, parametros) => target.sql.query(texto, parametros) as Promise<unknown[]>, borrar)
  for (const r of resultados) {
    console.log(`  ${r.error ? '✖' : '·'} ${r.etiqueta}: ${r.cantidad} ${borrar ? 'borrado(s)' : 'por borrar'}${r.error ? ` — ${r.error}` : ''}`)
    if (r.muestra?.length) console.log(`      ej.: ${r.muestra.join(' | ')}`)
  }
  if (borrar && resultados.some((r) => r.error)) {
    console.error('\nSe cortó en el primer error: lo que sigue no se tocó.')
    process.exitCode = 1
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})

/**
 * LS11 · Limpia de staging la deuda de las corridas e2e (ver scripts/lib/limpiar-staging-e2e.ts: qué entra y qué no).
 *
 *   npx tsx scripts/limpiar-staging-e2e.ts --env=staging              (seco: sólo cantidades por tipo, sin nombres)
 *   npx tsx scripts/limpiar-staging-e2e.ts --env=staging --aplicar    (borra, todo en una transacción)
 *
 * Se niega a correr sin `--env=staging`, si el marcador `deployment_env` de la base no dice `staging` o si su
 * `origin_host` no es el host actual.
 */
import { resolveDbTarget } from './lib/db-target'
import { correrLimpieza, exigirStaging, opcionesDe, type DestinoDeLimpieza } from './lib/limpiar-staging-e2e'

async function main() {
  exigirStaging(process.argv)
  const { aplicar } = opcionesDe(process.argv)
  const target = await resolveDbTarget({ action: 'limpieza de datos e2e en staging (LS11)', destructive: aplicar })
  await correrLimpieza(target as unknown as DestinoDeLimpieza, aplicar)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})

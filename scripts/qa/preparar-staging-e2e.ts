/**
 * CS1 · Deja staging listo para los e2e (ver scripts/qa/lib/preparar-staging-e2e.ts: qué hace y qué no).
 *
 *   npx tsx scripts/qa/preparar-staging-e2e.ts --env=staging             (en seco: solo cantidades, sin nombres)
 *   npx tsx scripts/qa/preparar-staging-e2e.ts --env=staging --aplicar   (renueva la prueba de la docente y poda el repaso «E2E»)
 *
 * Se niega a correr sin `--env=staging` o si el marcador `deployment_env` no dice `staging`.
 */
import { resolveDbTarget } from '../lib/db-target'
import { correrPreparacion, exigirStaging, opcionesDe, type DestinoDePreparacion } from './lib/preparar-staging-e2e'

async function main() {
  exigirStaging(process.argv)
  const { aplicar } = opcionesDe(process.argv)
  const target = await resolveDbTarget({ action: 'preparar staging para los e2e (CS1)', destructive: aplicar })
  await correrPreparacion(target as unknown as DestinoDePreparacion, aplicar)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})

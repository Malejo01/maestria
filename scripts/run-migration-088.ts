import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolveDbTarget } from './lib/db-target'
import { recordMigration } from './lib/migration-registry'

/**
 * Migración 088 (EQE5.1, J6): borrar la cuenta y volver no devuelve beneficios (no cambia filas; se puede volver a correr).
 *
 *   npx tsx scripts/run-migration-088.ts --env=staging
 *
 * Sin `--env` apunta a producción y pide confirmación (scripts/lib/db-target.ts).
 */
async function run() {
  const { sql } = await resolveDbTarget({ action: 'migración 088 (los beneficios de las cuentas borradas)' })
  const [previa] = (await sql.query(`SELECT to_regclass('cuentas_borradas') IS NOT NULL AS esta`)) as { esta: boolean }[]
  if (previa?.esta !== true) throw new Error('Falta la 087: correla primero')

  const statements = readFileSync(join(process.cwd(), 'scripts', '088-beneficios-de-cuentas-borradas.sql'), 'utf8')
    .split(/;\s*\n/)
    .map((chunk) => chunk.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n').trim())
    .filter((chunk) => chunk.length > 0)

  console.log(`Ejecutando migración 088 (beneficios de cuentas borradas) — ${statements.length} sentencias...`)
  for (const [index, statement] of statements.entries()) {
    const label = statement.replace(/\s+/g, ' ').slice(0, 70)
    try {
      await sql.query(statement)
      console.log(`  ✔ ${index + 1}/${statements.length} ${label}...`)
    } catch (error) {
      console.error(`  ✖ ${index + 1}/${statements.length} ${label}...`)
      throw error
    }
  }

  const [columnas] = (await sql.query(
    `SELECT COUNT(*)::int AS n FROM information_schema.columns
     WHERE table_schema = 'public' AND ((table_name = 'users' AND column_name IN ('pago_antes', 'materias_de_antes'))
       OR (table_name = 'codigos_descuento_usos' AND column_name = 'canjeado_antes')
       OR (table_name = 'cuentas_borradas' AND column_name = 'beneficios'))`,
  )) as { n: number }[]
  if (columnas?.n !== 4) throw new Error('No quedaron las cuatro columnas de la 088')

  await recordMigration(sql, '088')
  console.log('✅ ¡Migración 088 ejecutada con éxito en PostgreSQL / Neon!')
}

run().catch((err) => {
  console.error('❌ Error en la migración:', err)
  process.exit(1)
})

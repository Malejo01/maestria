import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolveDbTarget } from './lib/db-target'
import { recordMigration } from './lib/migration-registry'

/**
 * Migración 089 (EQE6.1, J11): otro intento a un solo alumno (no cambia filas; se puede volver a correr).
 *
 *   npx tsx scripts/run-migration-089.ts --env=staging
 *
 * Sin `--env` apunta a producción y pide confirmación (scripts/lib/db-target.ts).
 */
async function run() {
  const { sql } = await resolveDbTarget({ action: 'migración 089 (otro intento a un solo alumno)' })
  const statements = readFileSync(join(process.cwd(), 'scripts', '089-intentos-de-mas.sql'), 'utf8')
    .split(/;\s*\n/)
    .map((chunk) => chunk.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n').trim())
    .filter((chunk) => chunk.length > 0)

  console.log(`Ejecutando migración 089 (otro intento a un solo alumno) — ${statements.length} sentencias...`)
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

  const [tabla] = (await sql.query(`SELECT to_regclass('intentos_de_mas') IS NOT NULL AS esta`)) as { esta: boolean }[]
  if (tabla?.esta !== true) throw new Error('No quedó la tabla intentos_de_mas')

  await recordMigration(sql, '089')
  console.log('✅ ¡Migración 089 ejecutada con éxito en PostgreSQL / Neon!')
}

run().catch((err) => {
  console.error('❌ Error en la migración:', err)
  process.exit(1)
})

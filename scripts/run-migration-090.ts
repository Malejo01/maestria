import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolveDbTarget } from './lib/db-target'
import { recordMigration } from './lib/migration-registry'

/**
 * Migración 090 (EQE6.2, J11): el aviso de cambio de fecha (no cambia filas; se puede volver a correr).
 *
 *   npx tsx scripts/run-migration-090.ts --env=staging
 *
 * Sin `--env` apunta a producción y pide confirmación (scripts/lib/db-target.ts).
 */
async function run() {
  const { sql } = await resolveDbTarget({ action: 'migración 090 (el aviso de cambio de fecha)' })
  const statements = readFileSync(join(process.cwd(), 'scripts', '090-cambio-de-fecha-de-la-tarea.sql'), 'utf8')
    .split(/;\s*\n/)
    .map((chunk) => chunk.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n').trim())
    .filter((chunk) => chunk.length > 0)

  console.log(`Ejecutando migración 090 (el aviso de cambio de fecha) — ${statements.length} sentencias...`)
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

  const [columnas] = (await sql.query(`SELECT COUNT(*) = 2 AS esta FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'classroom_assignments' AND column_name IN ('cambio', 'cambio_el')`)) as { esta: boolean }[]
  if (columnas?.esta !== true) throw new Error('No quedaron las dos columnas de classroom_assignments')

  await recordMigration(sql, '090')
  console.log('✅ ¡Migración 090 ejecutada con éxito en PostgreSQL / Neon!')
}

run().catch((err) => {
  console.error('❌ Error en la migración:', err)
  process.exit(1)
})

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolveDbTarget } from './lib/db-target'
import { recordMigration } from './lib/migration-registry'

/**
 * Migración 086 (EQE2.2, G3): los pagos quedan cuando se borra la cuenta (no cambia filas; se puede volver a correr). El SQL vive en su
 * propio archivo y se parte por sentencia porque el driver serverless de neon manda una sentencia por llamada.
 *
 *   npx tsx scripts/run-migration-086.ts --env=staging
 *
 * Sin `--env` apunta a producción y pide confirmación (scripts/lib/db-target.ts).
 */
async function run() {
  const { sql } = await resolveDbTarget({
    action: 'migración 086 (los pagos se conservan al borrar la cuenta)',
  })
  const file = readFileSync(join(process.cwd(), 'scripts', '086-pagos-sin-la-persona.sql'), 'utf8')

  const statements = file
    .split(/;\s*\n/)
    .map((chunk) => chunk.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n').trim())
    .filter((chunk) => chunk.length > 0)

  console.log(`Ejecutando migración 086 (pagos sin la persona) — ${statements.length} sentencias...`)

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

  const [columna] = (await sql.query(
    `SELECT is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'pagos' AND column_name = 'user_id'`,
  )) as { is_nullable: string }[]
  if (columna?.is_nullable !== 'YES') throw new Error('pagos.user_id sigue sin admitir NULL')
  console.log('  · pagos.user_id admite NULL')

  await recordMigration(sql, '086')

  console.log('✅ ¡Migración 086 ejecutada con éxito en PostgreSQL / Neon!')
}

run().catch((err) => {
  console.error('❌ Error en la migración:', err)
  process.exit(1)
})

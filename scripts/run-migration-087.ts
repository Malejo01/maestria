import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolveDbTarget } from './lib/db-target'
import { recordMigration } from './lib/migration-registry'

/**
 * Migración 087 (EQE4, H6): el consumo de IA queda cuando se borra la cuenta (no cambia filas; se puede volver a correr). El SQL vive en su
 * propio archivo y se parte por sentencia porque el driver serverless de neon manda una sentencia por llamada.
 *
 *   npx tsx scripts/run-migration-087.ts --env=staging
 *
 * Sin `--env` apunta a producción y pide confirmación (scripts/lib/db-target.ts).
 */
async function run() {
  const { sql } = await resolveDbTarget({
    action: 'migración 087 (el consumo de IA se conserva al borrar la cuenta)',
  })
  const file = readFileSync(join(process.cwd(), 'scripts', '087-consumo-de-cuentas-borradas.sql'), 'utf8')

  const statements = file
    .split(/;\s*\n/)
    .map((chunk) => chunk.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n').trim())
    .filter((chunk) => chunk.length > 0)

  console.log(`Ejecutando migración 087 (consumo de cuentas borradas) — ${statements.length} sentencias...`)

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

  // Una clave vieja con CASCADE seguiría borrando el consumo: en cada tabla tiene que haber una sola, con SET NULL.
  for (const tabla of ['ai_usage_log', 'practicas_extra']) {
    const claves = (await sql.query(
      `SELECT confdeltype FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f' AND confrelid = 'users'::regclass`,
      [tabla],
    )) as { confdeltype: string }[]
    if (claves.length !== 1 || claves[0].confdeltype !== 'n') throw new Error(`${tabla}.user_id no quedó en ON DELETE SET NULL`)
    const [columnas] = (await sql.query(
      `SELECT COUNT(*)::int AS n FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = $1
         AND ((column_name = 'user_id' AND is_nullable = 'YES') OR column_name = 'cuenta_borrada')`,
      [tabla],
    )) as { n: number }[]
    if (columnas?.n !== 2) throw new Error(`${tabla} no quedó con user_id opcional y cuenta_borrada`)
    console.log(`  · ${tabla} conserva lo usado sin la persona`)
  }

  await recordMigration(sql, '087')

  console.log('✅ ¡Migración 087 ejecutada con éxito en PostgreSQL / Neon!')
}

run().catch((err) => {
  console.error('❌ Error en la migración:', err)
  process.exit(1)
})

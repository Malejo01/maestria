import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolveDbTarget } from './lib/db-target'
import { recordMigration } from './lib/migration-registry'

/**
 * Migración 065 (tipos-de-mail-ay, AY): ampliar el CHECK de mails_enviados.tipo. Mismo runner que la 063.
 * El SQL vive en su propio archivo y se parte por sentencia
 * porque el driver serverless de neon manda una sentencia por llamada.
 *
 *   npx tsx scripts/run-migration-065.ts --env=staging
 *
 * Sin `--env` apunta a producción y pide confirmación (scripts/lib/db-target.ts).
 */
async function run() {
  const { sql } = await resolveDbTarget({
    action: 'migración 065 (tipos-de-mail-ay)',
  })
  // Idempotente sin hueco: si el CHECK nuevo ya está validado, no hay nada que hacer (no se vuelve a tocar la tabla).
  const ya = (await sql.query(`SELECT convalidated FROM pg_constraint WHERE conname = 'mails_enviados_tipo_check_ay' AND conrelid = to_regclass('mails_enviados')`)) as { convalidated: boolean }[]
  if (ya[0]?.convalidated === true) {
    await recordMigration(sql, '065')
    console.log('✅ La migración 065 ya estaba aplicada: no se cambió nada.')
    return
  }
  const file = readFileSync(join(process.cwd(), 'scripts', '065-tipos-de-mail-ay.sql'), 'utf8')

  const statements = file
    .split(/;\s*\n/)
    .map((chunk) => chunk.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n').trim())
    .filter((chunk) => chunk.length > 0)

  console.log(`Ejecutando migración 065 (tipos-de-mail-ay) — ${statements.length} sentencias...`)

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

  await recordMigration(sql, '065')

  console.log('✅ ¡Migración 065 ejecutada con éxito en PostgreSQL / Neon!')
}

run().catch((err) => {
  console.error('❌ Error en la migración:', err)
  process.exit(1)
})

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolveDbTarget } from './lib/db-target'
import { recordMigration } from './lib/migration-registry'

/**
 * Migración 083 (COM8a): el aviso por mail cuando se publica la materia pedida (una tabla y el CHECK de mails_enviados.tipo ampliado
 * sin hueco, aditiva e idempotente). El SQL vive en su propio archivo y se parte por sentencia
 * porque el driver serverless de neon manda una sentencia por llamada.
 *
 *   npx tsx scripts/run-migration-083.ts --env=staging
 *
 * Sin `--env` apunta a producción y pide confirmación (scripts/lib/db-target.ts).
 */
async function run() {
  const { sql } = await resolveDbTarget({
    action: 'migración 083 (aviso de materia publicada)',
  })
  const file = readFileSync(join(process.cwd(), 'scripts', '083-aviso-de-materia-publicada.sql'), 'utf8')

  let statements = file
    .split(/;\s*\n/)
    .map((chunk) => chunk.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n').trim())
    .filter((chunk) => chunk.length > 0)

  // Idempotente sin hueco: si el CHECK nuevo ya está validado, no se vuelve a tocar mails_enviados (la tabla nueva sí se crea si falta).
  const ya = (await sql.query(`SELECT convalidated FROM pg_constraint WHERE conname = 'mails_enviados_tipo_check_cm' AND conrelid = to_regclass('mails_enviados')`)) as { convalidated: boolean }[]
  if (ya[0]?.convalidated === true) {
    statements = statements.filter((s) => !/mails_enviados/.test(s))
    console.log('  · el CHECK de mails_enviados.tipo ya estaba ampliado: no se toca.')
  }

  console.log(`Ejecutando migración 083 (aviso de materia publicada) — ${statements.length} sentencias...`)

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

  await recordMigration(sql, '083')

  console.log('✅ ¡Migración 083 ejecutada con éxito en PostgreSQL / Neon!')
}

run().catch((err) => {
  console.error('❌ Error en la migración:', err)
  process.exit(1)
})

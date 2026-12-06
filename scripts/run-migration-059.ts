import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolveDbTarget } from './lib/db-target'
import { recordMigration } from './lib/migration-registry'

/**
 * Migración 059 (retirar topic_mastery, AM12).
 *
 *   npx tsx scripts/run-migration-059.ts --env=staging
 *
 * Sin `--env` apunta a producción y pide confirmación (scripts/lib/db-target.ts).
 * En producción se corre DESPUÉS del deploy que trae AM12.
 *
 * Antes de borrar guarda todas las filas en scripts/backups/ (ignorado por git):
 * si la tabla tiene filas y no se puede escribir la copia, no borra nada.
 */
async function run() {
  const { sql, environment, host } = await resolveDbTarget({
    action: 'migración 059 (retirar topic_mastery)',
  })

  const existe = (await sql`SELECT to_regclass('public.topic_mastery') IS NOT NULL AS existe`) as { existe: boolean }[]
  if (existe[0]?.existe) {
    const filas = (await sql`SELECT * FROM topic_mastery ORDER BY id`) as unknown[]
    const carpeta = join(process.cwd(), 'scripts', 'backups')
    if (!existsSync(carpeta)) mkdirSync(carpeta, { recursive: true })
    const fecha = new Date().toISOString().replace(/[:.]/g, '-')
    const archivo = join(carpeta, `topic_mastery-${environment}-${fecha}.json`)
    writeFileSync(archivo, JSON.stringify({ host, environment, filas }, null, 2))
    console.log(`  ✔ copia de ${filas.length} filas en ${archivo}`)
  } else {
    console.log('  · topic_mastery ya no existe: no hay nada que copiar.')
  }

  const file = readFileSync(join(process.cwd(), 'scripts', '059-retirar-topic-mastery.sql'), 'utf8')
  const statements = file
    .split(/;\s*\n/)
    .map((chunk) => chunk.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n').trim())
    .filter((chunk) => chunk.length > 0)

  console.log(`Ejecutando migración 059 (retirar topic_mastery) — ${statements.length} sentencias...`)
  for (const [index, statement] of statements.entries()) {
    await sql.query(statement)
    console.log(`  ✔ ${index + 1}/${statements.length} ${statement.replace(/\s+/g, ' ').slice(0, 70)}`)
  }

  await recordMigration(sql, '059')
  console.log('✅ Migración 059 ejecutada.')
}

run().catch((err) => {
  console.error('❌ Error en la migración:', err)
  process.exit(1)
})

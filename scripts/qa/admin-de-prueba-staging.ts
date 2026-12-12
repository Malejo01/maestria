/**
 * Crea (o deja como está) un usuario admin FICTICIO en staging para los e2e de /admin
 * (BR1, BR5, AW4). Es ficticio: id y email inventados, dominio .invalid.
 *
 *   npx tsx scripts/qa/admin-de-prueba-staging.ts
 *
 * El dev server lo reconoce como admin si se levanta con
 *   ADMIN_EMAILS=stg-admin-qa@staging.invalid bash scripts/qa/dev-staging-claude.sh
 * (Next no pisa una variable que ya está en el entorno: no hace falta tocar ningún .env).
 * Solo corre contra una base marcada staging (sqlDeStaging lo exige).
 */
import { sqlDeStaging } from '../../e2e/ayudas'

export const ADMIN_DE_PRUEBA = { id: 'stg-admin-qa', email: 'stg-admin-qa@staging.invalid' }

async function main() {
  const sql = await sqlDeStaging()
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at)
    VALUES (${ADMIN_DE_PRUEBA.id}, ${ADMIN_DE_PRUEBA.email}, 'Admin de prueba', 'DOCENTE', true, false, NOW(), NOW())
    ON CONFLICT (id) DO NOTHING
  `
  console.log(`Admin de prueba en staging: id=${ADMIN_DE_PRUEBA.id}`)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})

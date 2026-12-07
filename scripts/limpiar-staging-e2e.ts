/**
 * LS11 · Limpia de staging la deuda de las corridas e2e (ver scripts/lib/limpiar-staging-e2e.ts: qué entra y qué no).
 *
 *   npx tsx scripts/limpiar-staging-e2e.ts --env=staging              (seco: sólo cantidades por tipo, sin nombres)
 *   npx tsx scripts/limpiar-staging-e2e.ts --env=staging --aplicar    (borra, todo en una transacción)
 *
 * Se niega a correr sin `--env=staging` Y si el marcador `deployment_env` de la base no dice `staging`.
 */
import { resolveDbTarget } from './lib/db-target'
import { exigirMarcadorStaging, exigirStaging, opcionesDe, pasosDeLimpieza, SQL_E2E_EN_CURSO } from './lib/limpiar-staging-e2e'

async function main() {
  exigirStaging(process.argv)
  const { aplicar } = opcionesDe(process.argv)
  const target = await resolveDbTarget({ action: 'limpieza de datos e2e en staging (LS11)', destructive: aplicar })
  exigirMarcadorStaging(target.environment)
  if (target.isRealProduction) throw new Error('La base figura como producción real. Abortado.')

  const pasos = pasosDeLimpieza()
  const n = async (texto: string, parametros: unknown[]) => ((await target.sql.query(texto, parametros)) as { n: number }[])[0]?.n ?? 0

  console.log(aplicar ? '\nAPLICANDO la limpieza (una transacción)…\n' : '\nModo seco (no borra nada). Agregá --aplicar para borrar.\n')
  const antes: Record<string, number> = {}
  for (const p of pasos) {
    antes[p.clave] = await n(p.contar, p.parametros)
    console.log(`  · ${p.etiqueta}: ${antes[p.clave]}`)
    for (const a of p.arrastra) console.log(`      arrastra ${a.etiqueta}: ${await n(a.contar, p.parametros)}`)
  }
  const sinTarea = await n(`SELECT count(*)::int AS n FROM quiz_attempts WHERE classroom_id IS NOT NULL AND assignment_id IS NULL`, [])
  console.log(`\n  (no se borra) intentos de grupo sin tarea: ${sinTarea} — incluye los de la alumna y los alumnos del seed.`)

  if (!aplicar) {
    // Comprueba que el mecanismo de transacción del driver anda, sin tocar nada.
    await target.sql.transaction([target.sql.query('SELECT 1 AS ok')])
    console.log('\n  La transacción de prueba (SELECT 1) funciona.')
    return
  }

  // Un e2e que está corriendo crea docentes aa4-docente-*: si hay uno de los últimos 10 minutos, no se aplica.
  const enCurso = await n(SQL_E2E_EN_CURSO, [])
  if (enCurso > 0) throw new Error(`Hay ${enCurso} docente(s) aa4-docente-* creados en los últimos 10 minutos: un e2e puede estar corriendo. No se borra nada.`)

  await target.sql.transaction(pasos.map((p) => target.sql.query(p.borrar, p.parametros)))
  console.log('\nListo. Cantidades que quedan (deberían ser 0):')
  for (const p of pasos) console.log(`  · ${p.etiqueta}: ${await n(p.contar, p.parametros)}`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})

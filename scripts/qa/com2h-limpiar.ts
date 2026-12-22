/**
 * COM2h · La limpieza de los invitados de la medición, APARTE del spec: borrar al invitado arrastra su `ai_usage_log` (ON DELETE CASCADE), así que
 * se corre DESPUÉS de `com2h-resumen.ts`.
 *
 *   npx tsx scripts/qa/com2h-limpiar.ts --env=staging            (seco: cuenta y muestra, no borra)
 *   npx tsx scripts/qa/com2h-limpiar.ts --env=staging --borrar   (borra)
 *
 * Borra SOLO `users` invitados (`is_guest = TRUE`) cuyo nombre o id empieza con `stg-com2h-`, y sus materias (`teacher_programs` personales)
 * por id. El nombre es el que el spec le puso al entrar por el portal (el id de un invitado lo genera la app). Deja el banco armado
 * (`banco_programa_*`) y el seed del instituto: son para las pruebas siguientes. Se niega sin `--env=staging` y si la base no está marcada staging.
 */
import { resolveDbTarget, type Sql } from '../lib/db-target'

export const PREFIJO_DE_COM2H = 'stg-com2h-'

/** Se niega fuera de staging: sin `--env=staging` en la línea de comandos, o con una base que no está marcada `staging`. */
export function exigirStaging(argv: readonly string[], ambienteDeLaBase?: string): void {
  if (!argv.includes('--env=staging')) throw new Error('com2h-limpiar solo corre contra staging: agregá --env=staging.')
  if (ambienteDeLaBase !== undefined && ambienteDeLaBase !== 'staging') throw new Error(`La base no es staging (${ambienteDeLaBase}). Abortado.`)
}

export const quiereBorrar = (argv: readonly string[]): boolean => argv.includes('--borrar')

export interface Invitado {
  id: string
  name: string | null
}

/** ¿Es uno de los invitados de la medición? El prefijo va en el nombre o en el id, y tiene que ser un invitado (nunca una cuenta). */
export function esInvitadoDeCom2h(u: { id: string; name: string | null; is_guest: boolean }): boolean {
  return u.is_guest === true && ((u.name ?? '').startsWith(PREFIJO_DE_COM2H) || u.id.startsWith(PREFIJO_DE_COM2H))
}

type Ejecutar = (texto: string, parametros: unknown[]) => Promise<unknown[]>

/**
 * Las consultas, en orden (lo que cuelga, y al final los usuarios). Todo por id: nada borra por patrón salvo la búsqueda de los invitados.
 * Devuelve cuántos se encontraron y, si `borrar`, cuántas filas se fue llevando cada paso.
 */
export async function limpiarInvitados(ejecutar: Ejecutar, borrar: boolean): Promise<{ invitados: Invitado[]; materias: number[]; pasos: { etiqueta: string; filas: number }[] }> {
  const invitados = (await ejecutar(
    `SELECT id, name FROM users WHERE is_guest = TRUE AND (name LIKE $1 OR id LIKE $1) ORDER BY created_at`,
    [`${PREFIJO_DE_COM2H}%`],
  )) as Invitado[]
  const ids = invitados.map((i) => i.id)
  if (ids.length === 0) return { invitados, materias: [], pasos: [] }
  const materias = ((await ejecutar(`SELECT id FROM teacher_programs WHERE user_id = ANY($1) AND personal = TRUE`, [ids])) as { id: number }[]).map((m) => Number(m.id))
  const pasos: { etiqueta: string; filas: number }[] = []
  if (!borrar) return { invitados, materias, pasos }
  const paso = async (etiqueta: string, texto: string, parametros: unknown[]) => {
    const r = (await ejecutar(texto, parametros)) as unknown[]
    pasos.push({ etiqueta, filas: r.length })
  }
  await paso('quiz_answers', `DELETE FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE user_id = ANY($1)) RETURNING 1`, [ids])
  await paso('quiz_attempts', `DELETE FROM quiz_attempts WHERE user_id = ANY($1) RETURNING 1`, [ids])
  await paso('autodidacta_resultados', `DELETE FROM autodidacta_resultados WHERE user_id = ANY($1) RETURNING 1`, [ids])
  await paso('autodidacta_usos', `DELETE FROM autodidacta_usos WHERE user_id = ANY($1) RETURNING 1`, [ids])
  if (materias.length > 0) await paso('teacher_programs', `DELETE FROM teacher_programs WHERE id = ANY($1) AND user_id = ANY($2) AND personal = TRUE RETURNING 1`, [materias, ids])
  // `ai_usage_log` y `banco_programa_servidas` se van solas: ON DELETE CASCADE sobre users.
  await paso('users', `DELETE FROM users WHERE id = ANY($1) AND is_guest = TRUE RETURNING 1`, [ids])
  return { invitados, materias, pasos }
}

async function main() {
  const argv = process.argv.slice(2)
  exigirStaging(argv)
  const borrar = quiereBorrar(argv)
  const target = await resolveDbTarget({ action: 'limpieza de los invitados de COM2h en staging', destructive: borrar })
  exigirStaging(argv, target.environment)
  const sql: Sql = target.sql
  console.log(borrar ? '\nBORRANDO los invitados de COM2h…\n' : '\nModo seco (no borra nada). Agregá --borrar para hacerlo.\n')
  const [uso] = (await sql`
    SELECT COALESCE(SUM(a.estimated_cost_usd), 0)::float8 AS usd, COUNT(*)::int AS n
    FROM ai_usage_log a JOIN users u ON u.id = a.user_id WHERE u.is_guest = TRUE AND (u.name LIKE ${`${PREFIJO_DE_COM2H}%`} OR u.id LIKE ${`${PREFIJO_DE_COM2H}%`})
  `) as { usd: number; n: number }[]
  console.log(`ai_usage_log de esos invitados: ${uso.n} fila(s), USD ${Number(uso.usd).toFixed(4)} (se van con ellos: ¿ya corriste com2h-resumen.ts?).`)
  const r = await limpiarInvitados((texto, parametros) => sql.query(texto, parametros) as Promise<unknown[]>, borrar)
  console.log(`Invitados: ${r.invitados.length}${r.invitados.length ? ` (${r.invitados.map((i) => i.name ?? i.id).join(', ')})` : ''} · materias: ${r.materias.length}`)
  for (const p of r.pasos) console.log(`  · ${p.etiqueta}: ${p.filas} borrada(s)`)
}

// Solo corre como script: los tests importan lo de arriba sin disparar nada.
if (/com2h-limpiar\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}

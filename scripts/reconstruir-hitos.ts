import { resolveDbTarget } from './lib/db-target'
import { DIAS_PARA_ACTIVARSE, estaActivado } from '../lib/criterio-de-verificacion'

/**
 * AW1 · Reconstruye los hitos de activación (migración 064) desde los datos que
 * ya existen. Idempotente: `INSERT … ON CONFLICT DO NOTHING`, así que correrlo
 * dos veces no cambia nada, y no pisa un hito ya marcado en vivo.
 *
 *   npx tsx scripts/reconstruir-hitos.ts --env=staging [--dry-run]
 *
 * `--dry-run` sólo cuenta cuántos hitos faltan por tipo; no escribe.
 * Sin `--env` apunta a producción y pide confirmación (scripts/lib/db-target.ts).
 *
 * Quién cuenta (igual que en vivo, lib/hitos.ts): docentes (role DOCENTE) que no
 * son invitados, ni de ejemplo, ni admins (ADMIN_EMAILS del entorno elegido);
 * las materias, grupos y alumnos de ejemplo no cuentan. `activado` usa
 * `estaActivado` de lib/criterio-de-verificacion.ts, con los mismos datos que
 * /admin/embudo. No se reconstruyen las UTM (no existían): sólo el canal y el
 * ref de `users.origen` / `users.origen_ref`.
 */

const SOLO_CONTAR = process.argv.includes('--dry-run')

const elegibles = (soloDocentes: boolean) => `
  SELECT u.id, u.created_at, to_jsonb(u) ->> 'origen' AS origen, to_jsonb(u) ->> 'origen_ref' AS origen_ref
  FROM users u
  WHERE ${soloDocentes ? "u.role = 'DOCENTE' AND" : ''} COALESCE(u.is_guest, false) = false
    AND COALESCE((to_jsonb(u) ->> 'ejemplo')::boolean, false) = false
    AND NOT (lower(COALESCE(u.email, '')) = ANY($1::text[]))
`

/** Cada hito: una consulta que devuelve (user_id, ocurrio_el, canal, ref). */
const CONSULTAS: { hito: string; select: string }[] = [
  { hito: 'registro', select: `SELECT e.id AS user_id, e.created_at AS ocurrio_el, e.origen AS canal, e.origen_ref AS ref FROM e` },
  {
    hito: 'primera_materia',
    select: `SELECT e.id, MIN(p.created_at), NULL::text, NULL::text FROM e JOIN teacher_programs p ON p.user_id = e.id
      WHERE COALESCE((to_jsonb(p) ->> 'personal')::boolean, false) = false AND COALESCE((to_jsonb(p) ->> 'ejemplo')::boolean, false) = false
      GROUP BY e.id`,
  },
  {
    hito: 'primer_alumno',
    select: `SELECT x.teacher_id, MIN(x.cuando), NULL::text, NULL::text FROM (
        SELECT c.teacher_id, m.joined_at AS cuando FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
          WHERE m.user_id <> c.teacher_id AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
        UNION ALL
        SELECT c.teacher_id, i.created_at FROM classroom_invitations i JOIN classrooms c ON c.id = i.classroom_id
          WHERE COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
      ) x JOIN e ON e.id = x.teacher_id GROUP BY x.teacher_id`,
  },
  {
    hito: 'primera_tarea',
    select: `SELECT c.teacher_id, MIN(a.created_at), NULL::text, NULL::text FROM classroom_assignments a JOIN classrooms c ON c.id = a.classroom_id
      JOIN e ON e.id = c.teacher_id WHERE COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false GROUP BY c.teacher_id`,
  },
  {
    hito: 'primera_entrega',
    select: `SELECT c.teacher_id, MIN(att.completed_at), NULL::text, NULL::text FROM quiz_attempts att
      JOIN classroom_assignments a ON a.id = att.assignment_id JOIN classrooms c ON c.id = a.classroom_id JOIN e ON e.id = c.teacher_id
      LEFT JOIN users al ON al.id = att.user_id
      WHERE att.user_id <> c.teacher_id AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
        AND COALESCE((to_jsonb(al) ->> 'ejemplo')::boolean, false) = false AND att.completed_at IS NOT NULL
      GROUP BY c.teacher_id`,
  },
  {
    hito: 'primer_pago',
    select: `SELECT e.id, MIN(COALESCE(p.acreditado_el, p.actualizado_el)), NULL::text, NULL::text FROM pagos p JOIN e ON e.id = p.user_id
      WHERE p.estado = 'aprobado' GROUP BY e.id`,
  },
]

async function run() {
  const { sql } = await resolveDbTarget({ action: `reconstruir los hitos del docente (064)${SOLO_CONTAR ? ' — dry-run' : ''}` })
  const admins = (process.env.ADMIN_EMAILS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)

  const tabla = (await sql.query(`SELECT to_regclass('hitos_docente') AS tabla`)) as { tabla: string | null }[]
  if (!tabla[0]?.tabla) {
    console.error('Falta la migración 064. Corré primero: npx tsx scripts/run-migration-064.ts --env=staging')
    process.exit(1)
  }

  const resumen: Record<string, number> = {}
  for (const { hito, select } of CONSULTAS) {
    // `registro` no filtra por rol (en vivo se marca antes de elegirlo); el embudo filtra al leer.
    const origen = `WITH e AS (${elegibles(hito !== 'registro')}) ${select}`
    if (SOLO_CONTAR) {
      const filas = (await sql.query(
        `SELECT COUNT(*)::int AS n FROM (${origen}) s(user_id, ocurrio_el, canal, ref)
         WHERE NOT EXISTS (SELECT 1 FROM hitos_docente h WHERE h.user_id = s.user_id AND h.hito = '${hito}')`,
        [admins],
      )) as { n: number }[]
      resumen[hito] = filas[0].n
    } else {
      const filas = (await sql.query(
        `INSERT INTO hitos_docente (user_id, hito, ocurrio_el, canal, ref)
         SELECT s.user_id, '${hito}', s.ocurrio_el, s.canal, s.ref FROM (${origen}) s(user_id, ocurrio_el, canal, ref)
         WHERE s.ocurrio_el IS NOT NULL
         ON CONFLICT (user_id, hito) DO NOTHING RETURNING user_id`,
        [admins],
      )) as unknown[]
      resumen[hito] = filas.length
    }
  }

  // activado: el criterio de siempre, con los mismos datos que /admin/embudo.
  const docentes = (await sql.query(
    `WITH e AS (${elegibles(true)}),
     primeras AS (
       SELECT c.teacher_id, att.user_id, MIN(att.completed_at) AS primero
       FROM quiz_attempts att JOIN classroom_assignments a ON a.id = att.assignment_id JOIN classrooms c ON c.id = a.classroom_id
       WHERE att.user_id <> c.teacher_id AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
       GROUP BY c.teacher_id, att.user_id
     )
     SELECT e.id, e.created_at AS registro,
       EXISTS (SELECT 1 FROM teacher_programs p WHERE p.user_id = e.id
         AND COALESCE((to_jsonb(p) ->> 'personal')::boolean, false) = false AND COALESCE((to_jsonb(p) ->> 'ejemplo')::boolean, false) = false) AS tiene_materia,
       COALESCE((SELECT array_agg(x.primero ORDER BY x.primero) FROM primeras x WHERE x.teacher_id = e.id), '{}') AS primeras
     FROM e`,
    [admins],
  )) as { id: string; registro: string | Date; tiene_materia: boolean; primeras: (string | Date)[] | null }[]

  let activados = 0
  for (const d of docentes) {
    const primeras = Array.isArray(d.primeras) ? d.primeras : []
    const datos = { registro: d.registro, tieneMateria: d.tiene_materia === true, primerasPracticas: primeras }
    if (!estaActivado(datos)) continue
    const desde = new Date(d.registro).getTime()
    const hasta = desde + DIAS_PARA_ACTIVARSE * 24 * 60 * 60 * 1000
    const dentro = primeras.map((p) => new Date(p).getTime()).filter((t) => Number.isFinite(t) && t >= desde && t <= hasta).sort((a, b) => a - b)
    const momento = dentro[1] // la práctica que lo cumplió: la segunda dentro de los 7 días
    if (momento === undefined) continue
    const cuando = new Date(momento).toISOString()
    if (SOLO_CONTAR) {
      const ya = (await sql.query(`SELECT 1 FROM hitos_docente WHERE user_id = $1 AND hito = 'activado'`, [d.id])) as unknown[]
      if (ya.length === 0) activados++
    } else {
      const f = (await sql.query(
        `INSERT INTO hitos_docente (user_id, hito, ocurrio_el) VALUES ($1, 'activado', $2::timestamptz) ON CONFLICT (user_id, hito) DO NOTHING RETURNING user_id`,
        [d.id, cuando],
      )) as unknown[]
      activados += f.length
    }
  }
  resumen.activado = activados

  console.log(SOLO_CONTAR ? 'Hitos que faltan (dry-run, no se escribió nada):' : 'Hitos insertados:')
  for (const [hito, n] of Object.entries(resumen)) console.log(`  ${hito.padEnd(16)} ${n}`)
}

run().catch((err) => {
  console.error('❌ Error al reconstruir los hitos:', err)
  process.exit(1)
})

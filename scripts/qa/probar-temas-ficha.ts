/**
 * AU6a · Prueba de SOLO LECTURA de «Cómo le va en cada tema».
 *
 * Corre la consulta nueva de `leerTemas` (acierto por tema desde las respuestas)
 * para 3 alumnos de staging con intentos de varios temas, y la compara con el
 * cálculo viejo (el total del intento sumado a cada tema).
 *
 *   npx tsx scripts/qa/probar-temas-ficha.ts --env=staging
 *
 * Exige --env=staging y que la base se declare staging. Solo SELECT.
 */
import { resolveDbTarget } from '../lib/db-target'
import { armarTemas, intentoDesdeFila, temasDeIntentos } from '../../lib/alumnos-docente'

async function main() {
  if (!process.argv.includes('--env=staging')) {
    console.error('Este script exige --env=staging.')
    process.exit(1)
  }
  const { sql, environment, isRealProduction } = await resolveDbTarget({ action: 'probar temas de la ficha (solo lectura)', destructive: false })
  if (isRealProduction || environment !== 'staging') {
    console.error(`La base no se declara staging (${environment}). Abortado.`)
    process.exit(1)
  }

  const alumnos = (await sql`
    SELECT att.user_id, COUNT(*)::int AS intentos
    FROM quiz_attempts att
    JOIN classrooms c ON c.id = att.classroom_id
    WHERE cardinality(att.topics) > 1
      AND EXISTS (SELECT 1 FROM quiz_answers q WHERE q.quiz_attempt_id = att.id)
    GROUP BY att.user_id
    ORDER BY COUNT(*) DESC
    LIMIT 3
  `) as { user_id: string; intentos: number }[]

  if (alumnos.length === 0) console.log('No hay alumnos con intentos de varios temas y respuestas en esta base.')

  for (const { user_id: userId, intentos } of alumnos) {
    // La consulta nueva, igual a la de leerTemas con soloDe = este alumno.
    const filas = (await sql`
      SELECT att.id, att.user_id, att.assignment_id, att.topics,
             att.correct_answers, att.total_questions, att.ungraded_answers,
             to_char(att.completed_at AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') AS dia,
             (SELECT COALESCE(json_agg(json_build_object('t', q.topic_name, 'c', q.is_correct)), '[]'::json)
                FROM quiz_answers q WHERE q.quiz_attempt_id = att.id) AS respuestas
      FROM quiz_attempts att
      JOIN classrooms c ON c.id = att.classroom_id
      WHERE att.user_id = ${userId}
    `) as Record<string, unknown>[]
    const nuevo = armarTemas(temasDeIntentos(filas.map(intentoDesdeFila)).get(userId) ?? [])

    // El cálculo viejo, para comparar.
    const viejo = (await sql`
      SELECT t.tema,
             SUM(att.correct_answers)::int AS correctas,
             SUM(att.total_questions - COALESCE(att.ungraded_answers, 0))::int AS calificadas
      FROM quiz_attempts att
      JOIN classrooms c ON c.id = att.classroom_id
      CROSS JOIN LATERAL unnest(att.topics) AS t(tema)
      WHERE att.user_id = ${userId}
      GROUP BY t.tema
    `) as { tema: string; correctas: number; calificadas: number }[]

    console.log(`\n=== alumno ${userId.slice(0, 8)}… · ${intentos} intentos de varios temas ===`)
    console.log('tema'.padEnd(46), 'NUEVO'.padEnd(18), 'VIEJO')
    for (const t of nuevo) {
      const v = viejo.find((x) => x.tema.trim().toLowerCase() === t.tema.trim().toLowerCase())
      const nom = t.tema.length > 44 ? `${t.tema.slice(0, 43)}…` : t.tema
      console.log(
        nom.padEnd(46),
        `${t.correctas} bien de ${t.calificadas} (${t.estado})`.padEnd(18),
        v ? `${v.correctas} bien de ${v.calificadas}` : '—',
      )
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})

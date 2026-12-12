/**
 * BL5 · EXPLAIN de las consultas más pesadas de las pantallas del docente, el embudo y /api/quiz/history.
 *
 *   npx tsx scripts/qa/explain-consultas.ts --env=staging                 EXPLAIN (ANALYZE, BUFFERS): ejecuta los SELECT
 *   npx tsx scripts/qa/explain-consultas.ts --solo-explain [--env=...]    EXPLAIN a secas: planifica sin ejecutar
 *
 * Sin `--env=staging`, el modo con ANALYZE NO corre. `--solo-explain` es el único modo pensado para producción
 * (y ahí resolveDbTarget pide la confirmación de siempre). Las consultas son SÓLO lecturas (se verifica antes de correrlas).
 *
 * Los ids de prueba (un docente y un alumno que existan) se toman de la base con una consulta de sólo lectura y nunca se
 * imprimen ni se escriben: el informe sale sin ids, sin nombres y sin emails. Los textos SQL de abajo son copia de los del
 * código (se anota de dónde): si cambian allá, se actualizan acá.
 *
 * Escribe docs/rendimiento/consultas-<fecha>.md (o --salida=<ruta>).
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { resolveDbTarget } from '../lib/db-target'
import { esLectura, esSeqScanPreocupante, FILAS_DE_TABLA_GRANDE, leerModo, motivoDeRechazo, resumirPlan, type ResumenDePlan } from './lib/explain-consultas'

const rechazo = motivoDeRechazo(process.argv)
if (rechazo) {
  console.error(rechazo)
  process.exit(1)
}
const { modo } = leerModo(process.argv)

type Param = 'docente' | 'alumno' | 'dias' | 'campana'
interface Consulta {
  id: string
  pantalla: 'Hoy / Esta semana' | 'Ficha del alumno' | 'Mis alumnos' | 'Embudo (admin)' | '/history'
  fuente: string
  params: Param[]
  sql: string
}

const SIN_EJEMPLO = `COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false`
const ES_AUTODIDACTA = `(CASE WHEN jsonb_exists(to_jsonb(att), 'materia_personal_id') THEN to_jsonb(att) ->> 'materia_personal_id' IS NOT NULL
          ELSE EXISTS (SELECT 1 FROM teacher_programs pp WHERE att.assignment_id IS NULL AND att.classroom_id IS NULL AND pp.user_id = att.user_id AND pp.personal = TRUE AND pp.subject_name = att.subject) END)`

const CONSULTAS: Consulta[] = [
  {
    id: 'semana',
    pantalla: 'Hoy / Esta semana',
    fuente: 'lib/esta-semana-server.ts · leerEstaSemana (intentos de los últimos días por alumno)',
    params: ['docente', 'dias'],
    sql: `SELECT att.user_id, COUNT(*)::int AS intentos,
       COALESCE(SUM(att.total_questions) FILTER (WHERE att.assignment_id IS NULL), 0)::int AS ejercicios,
       COALESCE(SUM(att.correct_answers) FILTER (WHERE att.assignment_id IS NULL), 0)::int AS correctas,
       COALESCE(SUM(att.total_questions - COALESCE(att.ungraded_answers, 0)) FILTER (WHERE att.assignment_id IS NULL), 0)::int AS calificadas
FROM quiz_attempts att
JOIN classrooms c ON c.id = att.classroom_id
LEFT JOIN classroom_assignments asg ON asg.id = att.assignment_id
LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
WHERE c.teacher_id = $1 AND c.status = 'open' AND att.user_id <> $1
  AND COALESCE(to_jsonb(tq) ->> 'tipo', 'tarea') <> 'diagnostico'
  AND ${SIN_EJEMPLO}
  AND att.completed_at >= NOW() - make_interval(days => $2::int)
GROUP BY att.user_id`,
  },
  {
    id: 'tareas-de-la-semana',
    pantalla: 'Hoy / Esta semana',
    fuente: 'lib/esta-semana-server.ts · leerEstaSemana (mejor intento de cada tarea de la semana)',
    params: ['docente', 'dias'],
    sql: `SELECT att.user_id, att.assignment_id,
       MAX(att.correct_answers::float / NULLIF(att.total_questions - COALESCE(att.ungraded_answers, 0), 0)) AS mejor
FROM quiz_attempts att
JOIN classrooms c ON c.id = att.classroom_id
JOIN classroom_assignments asg ON asg.id = att.assignment_id
JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
WHERE c.teacher_id = $1 AND c.status = 'open' AND att.user_id <> $1
  AND COALESCE(to_jsonb(tq) ->> 'tipo', 'tarea') <> 'diagnostico'
  AND ${SIN_EJEMPLO}
  AND att.completed_at >= NOW() - make_interval(days => $2::int)
GROUP BY att.user_id, att.assignment_id`,
  },
  {
    id: 'asignadas-y-entregadas',
    pantalla: 'Hoy / Esta semana',
    fuente: 'lib/esta-semana-server.ts · leerEstaSemana (tareas asignadas y entregadas por alumno)',
    params: ['docente', 'dias'],
    sql: `SELECT m.user_id, COUNT(DISTINCT a.id)::int AS asignadas, COUNT(DISTINCT att.assignment_id)::int AS entregadas
FROM classroom_members m
JOIN classrooms c ON c.id = m.classroom_id
JOIN classroom_assignments a ON a.classroom_id = c.id
JOIN teacher_quizzes tq ON tq.id = a.teacher_quiz_id
LEFT JOIN quiz_attempts att ON att.assignment_id = a.id AND att.user_id = m.user_id
WHERE c.teacher_id = $1 AND c.status = 'open' AND m.status = 'active'
  AND ${SIN_EJEMPLO}
  AND COALESCE(to_jsonb(tq) ->> 'tipo', 'tarea') <> 'diagnostico'
  AND (a.opens_at IS NULL OR a.opens_at <= NOW())
  AND (a.due_at IS NULL OR a.due_at >= NOW() - make_interval(days => $2::int))
GROUP BY m.user_id`,
  },
  {
    id: 'rindiendo-ahora',
    pantalla: 'Hoy / Esta semana',
    fuente: 'lib/rindiendo-ahora-server.ts · leerRindiendoAhora (latidos de los últimos 2 minutos; necesita la 060)',
    params: ['docente'],
    sql: `SELECT p.user_id, a.classroom_id, p.assignment_id, MAX(p.actualizada_el) AS ultima
FROM progreso_en_vivo p
JOIN classroom_assignments a ON a.id = p.assignment_id
JOIN classrooms c ON c.id = a.classroom_id
WHERE c.teacher_id = $1 AND c.status = 'open'
  AND ${SIN_EJEMPLO}
  AND p.user_id <> $1
  AND EXISTS (SELECT 1 FROM classroom_members m WHERE m.classroom_id = a.classroom_id AND m.user_id = p.user_id AND m.status = 'active')
  AND p.actualizada_el >= NOW() - make_interval(mins => 2)
  AND p.intento_clave = (SELECT COUNT(*) + 1 FROM quiz_attempts qa WHERE qa.user_id = p.user_id AND qa.assignment_id = p.assignment_id)
GROUP BY p.user_id, a.classroom_id, p.assignment_id`,
  },
  {
    id: 'alumnos-actividad',
    pantalla: 'Mis alumnos',
    fuente: 'lib/alumnos-docente-server.ts · leerMisAlumnos (actividad por alumno; la usa también «Hoy»)',
    params: ['docente'],
    sql: `SELECT att.user_id, MAX(att.completed_at) AS ultima_vez, COUNT(*)::int AS intentos,
       COUNT(*) FILTER (WHERE att.assignment_id IS NULL)::int AS practicas,
       COUNT(*) FILTER (WHERE att.assignment_id IS NOT NULL AND COALESCE(to_jsonb(tq) ->> 'tipo', 'tarea') <> 'diagnostico')::int AS tareas_entregadas,
       COALESCE(SUM(att.correct_answers) FILTER (WHERE att.assignment_id IS NULL), 0)::int AS correctas,
       COALESCE(SUM(att.total_questions - COALESCE(att.ungraded_answers, 0)) FILTER (WHERE att.assignment_id IS NULL), 0)::int AS calificadas
FROM quiz_attempts att
JOIN classrooms c ON c.id = att.classroom_id
LEFT JOIN classroom_assignments asg ON asg.id = att.assignment_id
LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
WHERE c.teacher_id = $1 AND c.status = 'open'
GROUP BY att.user_id`,
  },
  {
    id: 'alumnos-temas',
    pantalla: 'Mis alumnos',
    fuente: 'lib/alumnos-docente-server.ts · leerTemas (todos los intentos del docente con sus respuestas; la usan Hoy, Esta semana y la ficha)',
    params: ['docente'],
    sql: `SELECT att.id, att.user_id, att.assignment_id, att.topics, att.correct_answers, att.total_questions, att.ungraded_answers,
       to_char(att.completed_at AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') AS dia,
       (SELECT COALESCE(json_agg(json_build_object('t', g.t, 'c', g.c, 'n', g.n)), '[]'::json)
          FROM (SELECT q.topic_name AS t, q.is_correct AS c, COUNT(*) AS n FROM quiz_answers q WHERE q.quiz_attempt_id = att.id GROUP BY q.topic_name, q.is_correct) g) AS respuestas
FROM quiz_attempts att
JOIN classrooms c ON c.id = att.classroom_id
WHERE c.teacher_id = $1 AND c.status = 'open'`,
  },
  {
    id: 'ficha-intentos',
    pantalla: 'Ficha del alumno',
    fuente: 'lib/alumnos-docente-server.ts · leerFichaAlumno (los 50 últimos intentos)',
    params: ['docente', 'alumno'],
    sql: `SELECT att.id, att.subject, att.topics, att.correct_answers, att.total_questions, COALESCE(att.ungraded_answers, 0) AS sin_calificar, att.completed_at,
       q.title AS tarea, a.teacher_quiz_id AS tarea_id, att.assignment_id, (att.assignment_id IS NOT NULL) AS de_tarea,
       (COALESCE(to_jsonb(q) ->> 'tipo', 'tarea') = 'diagnostico') AS es_diagnostico
FROM quiz_attempts att
JOIN classrooms c ON c.id = att.classroom_id
LEFT JOIN classroom_assignments a ON a.id = att.assignment_id
LEFT JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
WHERE c.teacher_id = $1 AND c.status = 'open' AND att.user_id = $2
ORDER BY att.completed_at DESC
LIMIT 50`,
  },
  {
    id: 'ficha-respuestas-de-practica',
    pantalla: 'Ficha del alumno',
    fuente: 'lib/alumnos-docente-server.ts · leerFichaAlumno (respuestas de la práctica, hasta 2000)',
    params: ['docente', 'alumno'],
    sql: `SELECT ans.topic_name, ans.is_correct, att.completed_at
FROM quiz_answers ans
JOIN quiz_attempts att ON att.id = ans.quiz_attempt_id
JOIN classrooms c ON c.id = att.classroom_id
WHERE c.teacher_id = $1 AND c.status = 'open' AND att.user_id = $2
  AND att.assignment_id IS NULL AND ans.is_correct IS NOT NULL AND ans.topic_name <> ''
ORDER BY att.completed_at DESC
LIMIT 2000`,
  },
  // LS279c: esta consulta COPIA el SQL de lib/errores-del-alumno-server.ts (leerErroresDelAlumno, con la vista de docente: sin classroomId,
  // límite 8); la subconsulta de materias reemplaza al `ANY($materias)` del código. Si cambia allá, se actualiza acá.
  {
    id: 'ficha-errores',
    pantalla: 'Ficha del alumno',
    fuente: 'lib/errores-del-alumno-server.ts · leerErroresDelAlumno (LS279b: errores abiertos con respuesta del alumno en un grupo del docente; las materias del docente van en una subconsulta)',
    params: ['docente', 'alumno'],
    sql: `SELECT m.id, m.topic_name, m.misconception_type, m.tip, m.created_at
FROM student_misconceptions m
WHERE m.user_id = $2 AND m.subject = ANY(SELECT subject_name FROM teacher_programs WHERE user_id = $1 AND status = 'active') AND m.resolved = FALSE
  AND EXISTS (SELECT 1 FROM quiz_attempts att JOIN classrooms c ON c.id = att.classroom_id JOIN quiz_answers ans ON ans.quiz_attempt_id = att.id
    WHERE att.user_id = m.user_id AND c.teacher_id = $1 AND ans.topic_name = m.topic_name)
ORDER BY m.created_at DESC
LIMIT 8`,
  },
  {
    id: 'embudo-docentes',
    pantalla: 'Embudo (admin)',
    fuente: 'lib/embudo-server.ts (la consulta grande: docentes, primer alumno y cinco alumnos)',
    params: [],
    sql: `WITH docentes AS (
  SELECT id, name, email, created_at FROM users WHERE role = 'DOCENTE' AND COALESCE(is_guest, false) = false
    AND COALESCE((to_jsonb(users) ->> 'ejemplo')::boolean, false) = false
),
intentos AS (
  SELECT c.teacher_id, att.user_id, MIN(att.completed_at) AS primero
  FROM quiz_attempts att
  JOIN classroom_assignments a ON a.id = att.assignment_id
  JOIN classrooms c ON c.id = a.classroom_id
  WHERE att.user_id <> c.teacher_id AND ${SIN_EJEMPLO}
  GROUP BY c.teacher_id, att.user_id
),
numerados AS (
  SELECT teacher_id, primero, ROW_NUMBER() OVER (PARTITION BY teacher_id ORDER BY primero) AS n FROM intentos
)
SELECT d.id, d.name, d.email, d.created_at AS registro,
  (SELECT MIN(p.created_at) FROM teacher_programs p WHERE p.user_id = d.id AND COALESCE((to_jsonb(p) ->> 'personal')::boolean, false) = false AND COALESCE((to_jsonb(p) ->> 'ejemplo')::boolean, false) = false) AS materia,
  (SELECT MIN(c.created_at) FROM classrooms c WHERE c.teacher_id = d.id AND ${SIN_EJEMPLO}) AS grupo,
  (SELECT MIN(a.created_at) FROM classroom_assignments a JOIN classrooms c ON c.id = a.classroom_id WHERE c.teacher_id = d.id AND ${SIN_EJEMPLO}) AS tarea,
  (SELECT primero FROM numerados x WHERE x.teacher_id = d.id AND x.n = 1) AS primer_alumno,
  (SELECT primero FROM numerados x WHERE x.teacher_id = d.id AND x.n = 5) AS cinco_alumnos
FROM docentes d`,
  },
  {
    id: 'embudo-hitos',
    pantalla: 'Embudo (admin)',
    fuente: 'lib/embudo-hitos-server.ts · docentesConHitos (docentes con la fecha de cada hito; necesita la 064)',
    params: [],
    sql: `SELECT u.id, u.email, u.created_at AS registro, to_jsonb(u) ->> 'origen' AS origen, to_jsonb(u) ->> 'origen_ref' AS origen_ref,
  r.canal AS hito_canal, r.ref AS hito_ref,
  (SELECT jsonb_object_agg(h.hito, h.ocurrio_el) FROM hitos_docente h WHERE h.user_id = u.id) AS hitos
FROM users u
LEFT JOIN hitos_docente r ON r.user_id = u.id AND r.hito = 'registro'
WHERE u.role = 'DOCENTE' AND COALESCE(u.is_guest, false) = false AND COALESCE((to_jsonb(u) ->> 'ejemplo')::boolean, false) = false`,
  },
  {
    id: 'embudo-filtro',
    pantalla: 'Embudo (admin)',
    fuente: 'lib/embudo-hitos-server.ts · idsDelFiltro y opcionesDelFiltro (filtro por campaña; necesita la 064)',
    params: ['campana'],
    sql: `SELECT user_id FROM hitos_docente WHERE hito = 'registro' AND utm_campaign = $1`,
  },
  {
    id: 'history-intentos',
    pantalla: '/history',
    fuente: 'app/api/quiz/history/route.ts (los 20 últimos intentos del alumno; se piden 21 para saber si hay más; primera página, sin cursor)',
    params: ['alumno'],
    sql: `SELECT att.id, att.subject, att.mode, att.topics, att.total_questions, att.correct_answers, att.incorrect_answers, att.score, att.passed, att.completed_at,
  (COALESCE(to_jsonb(tq) ->> 'tipo', 'tarea') = 'diagnostico') AS es_diagnostico,
  ${ES_AUTODIDACTA} AS es_autodidacta
FROM quiz_attempts att
LEFT JOIN classroom_assignments asg ON asg.id = att.assignment_id
LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
WHERE att.user_id = $1
  AND (NULL::timestamptz IS NULL OR (COALESCE(att.completed_at, 'infinity'::timestamptz), att.id) < (NULL::timestamptz, NULL::int))
ORDER BY att.completed_at DESC, att.id DESC
LIMIT 21`,
  },
  {
    id: 'history-intentos-pagina',
    pantalla: '/history',
    fuente: 'app/api/quiz/history/route.ts (LS58: la página siguiente, con `?antesDe=<fecha>|<id>`)',
    params: ['alumno'],
    sql: `SELECT att.id, att.subject, att.mode, att.topics, att.total_questions, att.correct_answers, att.incorrect_answers, att.score, att.passed, att.completed_at,
  (COALESCE(to_jsonb(tq) ->> 'tipo', 'tarea') = 'diagnostico') AS es_diagnostico,
  ${ES_AUTODIDACTA} AS es_autodidacta
FROM quiz_attempts att
LEFT JOIN classroom_assignments asg ON asg.id = att.assignment_id
LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
WHERE att.user_id = $1
  AND ('2026-01-01T00:00:00.123456Z'::timestamptz IS NULL OR (COALESCE(att.completed_at, 'infinity'::timestamptz), att.id) < ('2026-01-01T00:00:00.123456Z'::timestamptz, 1))
ORDER BY att.completed_at DESC, att.id DESC
LIMIT 21`,
  },
  {
    id: 'history-dominio',
    pantalla: '/history',
    fuente: 'app/api/quiz/history/route.ts (intentos con sus respuestas, para el dominio por tema; sin LIMIT)',
    params: ['alumno'],
    sql: `SELECT att.id, att.user_id, att.assignment_id, att.subject, att.topics, att.correct_answers, att.total_questions, att.ungraded_answers, att.completed_at,
  (SELECT COALESCE(json_agg(json_build_object('t', g.t, 'c', g.c, 'n', g.n)), '[]'::json)
                FROM (SELECT q.topic_name AS t, q.is_correct AS c, COUNT(*) AS n FROM quiz_answers q WHERE q.quiz_attempt_id = att.id GROUP BY q.topic_name, q.is_correct) g) AS respuestas
FROM quiz_attempts att
LEFT JOIN classroom_assignments asg ON asg.id = att.assignment_id
LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
WHERE att.user_id = $1
  AND COALESCE(to_jsonb(tq) ->> 'tipo', 'tarea') <> 'diagnostico'
  AND NOT ${ES_AUTODIDACTA}`,
  },
  {
    id: 'history-totales',
    pantalla: '/history',
    fuente: 'app/api/quiz/history/route.ts (totales de las tarjetas)',
    params: ['alumno'],
    sql: `SELECT att.subject, att.mode, (att.assignment_id IS NOT NULL) AS "deTarea", COUNT(*)::int AS attempts,
  COALESCE(SUM(att.correct_answers), 0)::int AS correct, COALESCE(SUM(att.correct_answers + att.incorrect_answers), 0)::int AS graded
FROM quiz_attempts att
LEFT JOIN classroom_assignments asg ON asg.id = att.assignment_id
LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
WHERE att.user_id = $1
  AND COALESCE(to_jsonb(tq) ->> 'tipo', 'tarea') <> 'diagnostico'
  AND NOT ${ES_AUTODIDACTA}
GROUP BY att.subject, att.mode, (att.assignment_id IS NOT NULL)
ORDER BY att.subject, att.mode, "deTarea"`,
  },
  {
    id: 'history-mejores',
    pantalla: '/history',
    fuente: 'app/api/quiz/history/route.ts (mejor intento de cada tarea)',
    params: ['alumno'],
    sql: `SELECT DISTINCT ON (att.assignment_id) att.subject, att.mode, att.correct_answers AS correct, (att.correct_answers + att.incorrect_answers)::int AS graded
FROM quiz_attempts att
JOIN classroom_assignments asg ON asg.id = att.assignment_id
JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
WHERE att.user_id = $1
  AND COALESCE(to_jsonb(tq) ->> 'tipo', 'tarea') <> 'diagnostico'
  AND att.correct_answers + att.incorrect_answers > 0
ORDER BY att.assignment_id, att.correct_answers::float / (att.correct_answers + att.incorrect_answers) DESC`,
  },
  {
    id: 'history-a-reforzar',
    pantalla: '/history',
    fuente: 'app/api/quiz/history/route.ts (errores abiertos del alumno)',
    params: ['alumno'],
    sql: `SELECT DISTINCT subject, topic_id AS "topicId" FROM student_misconceptions WHERE user_id = $1 AND resolved = FALSE`,
  },
]

const TABLAS = ['quiz_attempts', 'quiz_answers', 'classrooms', 'classroom_members', 'classroom_assignments', 'teacher_quizzes', 'teacher_programs', 'users', 'student_misconceptions', 'hitos_docente', 'progreso_en_vivo']

interface Resultado {
  consulta: Consulta
  resumen: ResumenDePlan | null
  error: string | null
}

async function run() {
  const target = await resolveDbTarget({
    action: modo === 'analyze' ? 'EXPLAIN (ANALYZE, BUFFERS) de las consultas del docente, el embudo y /history (sólo lecturas)' : 'EXPLAIN sin ANALYZE de las consultas del docente, el embudo y /history',
    // En producción (sólo con --solo-explain) pide la confirmación de siempre.
    destructive: true,
  })
  const sql = target.sql
  if (modo === 'analyze' && target.environment !== 'staging') {
    console.error(`La base marca "${target.environment}", no "staging": EXPLAIN ANALYZE no corre. Abortado sin ejecutar nada.`)
    process.exit(1)
  }

  // Ids de prueba: sólo lectura, nunca se imprimen. El docente con más intentos en sus grupos y su alumno más activo.
  const [d] = (await sql.query(
    `SELECT c.teacher_id AS id FROM quiz_attempts att JOIN classrooms c ON c.id = att.classroom_id WHERE att.user_id <> c.teacher_id GROUP BY c.teacher_id ORDER BY COUNT(*) DESC LIMIT 1`,
  )) as { id: string }[]
  if (!d) throw new Error('No hay ningún docente con intentos de alumnos en esta base: no hay con qué medir.')
  const [a] = (await sql.query(
    `SELECT att.user_id AS id FROM quiz_attempts att JOIN classrooms c ON c.id = att.classroom_id WHERE c.teacher_id = $1 AND att.user_id <> $1 GROUP BY att.user_id ORDER BY COUNT(*) DESC LIMIT 1`,
    [d.id],
  )) as { id: string }[]
  const valores: Record<Param, unknown> = { docente: d.id, alumno: a?.id ?? d.id, dias: 7, campana: 'prueba1' }

  const tamanos = (await sql.query(`SELECT relname, reltuples::bigint AS filas FROM pg_class WHERE relkind = 'r' AND relname = ANY($1)`, [TABLAS])) as { relname: string; filas: string }[]
  const filasDe = new Map(tamanos.map((t) => [t.relname, Number(t.filas)]))
  const [conteos] = (await sql.query(
    `SELECT (SELECT COUNT(*) FROM quiz_attempts att JOIN classrooms c ON c.id = att.classroom_id WHERE c.teacher_id = $1)::int AS intentos_del_docente,
            (SELECT COUNT(*) FROM quiz_attempts WHERE user_id = $2)::int AS intentos_del_alumno`,
    [d.id, valores.alumno],
  )) as { intentos_del_docente: number; intentos_del_alumno: number }[]

  const prefijo = modo === 'analyze' ? 'EXPLAIN (ANALYZE, BUFFERS) ' : 'EXPLAIN '
  const resultados: Resultado[] = []
  for (const c of CONSULTAS) {
    if (!esLectura(c.sql)) throw new Error(`La consulta ${c.id} no es una lectura: no se explica.`)
    try {
      const filas = (await sql.query(prefijo + c.sql, c.params.map((p) => valores[p]))) as Record<string, string>[]
      const lineas = filas.map((f) => String(f['QUERY PLAN']))
      resultados.push({ consulta: c, resumen: resumirPlan(lineas), error: null })
      process.stdout.write('.')
    } catch (error) {
      // Sin el mensaje entero: puede traer valores. Sólo el código y la primera línea sin comillas.
      const e = error as { code?: string; message?: string }
      resultados.push({ consulta: c, resumen: null, error: `${e.code ?? 'error'}: ${String(e.message ?? '').split('\n')[0].replace(/'[^']*'/g, "'…'").slice(0, 120)}` })
      process.stdout.write('x')
    }
  }
  console.log('')

  const md = armarInforme(resultados, filasDe, conteos, target.environment)
  const salida = process.argv.find((x) => x.startsWith('--salida='))?.slice('--salida='.length) ?? join('docs', 'rendimiento', `consultas-${new Date().toISOString().slice(0, 10)}.md`)
  mkdirSync(dirname(salida), { recursive: true })
  writeFileSync(salida, md, 'utf8')
  const ok = resultados.filter((r) => r.resumen).length
  console.log(`${ok}/${resultados.length} consultas explicadas. Informe: ${salida}`)
}

function armarInforme(resultados: Resultado[], filasDe: Map<string, number>, conteos: { intentos_del_docente: number; intentos_del_alumno: number }, entorno: string): string {
  const L: string[] = []
  const analyze = modo === 'analyze'
  L.push(`# Consultas lentas (BL5) · ${new Date().toISOString().slice(0, 10)}`, '')
  L.push(`- Modo: ${analyze ? '`EXPLAIN (ANALYZE, BUFFERS)` (ejecuta los SELECT)' : '`EXPLAIN` sin ANALYZE (planifica, no ejecuta: sin tiempos)'} · base: ${entorno}.`)
  L.push('- Ids de prueba: un docente y un alumno que existen en esa base, elegidos por la cantidad de intentos. No se escriben acá (ni nombres ni emails).')
  L.push(`- Volumen medido: ${conteos.intentos_del_docente} intentos en los grupos del docente de prueba; ${conteos.intentos_del_alumno} del alumno.`)
  L.push('- Script: `scripts/qa/explain-consultas.ts` (copia de las consultas, con la fuente de cada una).')
  L.push(`- Un seq scan sólo «preocupa» si la tabla tiene ${FILAS_DE_TABLA_GRANDE}+ filas estimadas y el nodo descarta más de lo que devuelve. **Staging es chico: un seq scan barato hoy puede ser caro con el volumen de producción**; por eso también se listan los que no preocupan todavía.`, '')
  L.push('## Tamaño de las tablas (filas estimadas)', '', '| Tabla | Filas |', '|---|---|')
  for (const [t, n] of [...filasDe].sort((x, y) => y[1] - x[1])) L.push(`| ${t} | ${n < 0 ? 'sin analizar' : n} |`)
  L.push('', '## Resumen', '', analyze ? '| Consulta | Pantalla | Ejecución | Seq scans (tabla) | Preocupantes |' : '| Consulta | Pantalla | Seq scans (tabla) | Preocupantes |', analyze ? '|---|---|---|---|---|' : '|---|---|---|---|')
  for (const r of resultados) {
    if (!r.resumen) {
      L.push(analyze ? `| ${r.consulta.id} | ${r.consulta.pantalla} | — | no se pudo (${r.error}) | — |` : `| ${r.consulta.id} | ${r.consulta.pantalla} | no se pudo (${r.error}) | — |`)
      continue
    }
    const seq = r.resumen.seqScans.map((s) => s.tabla).join(', ') || 'ninguno'
    const preocupantes = r.resumen.seqScans.filter((s) => esSeqScanPreocupante(s, filasDe.get(s.tabla))).map((s) => s.tabla).join(', ') || '—'
    L.push(analyze ? `| ${r.consulta.id} | ${r.consulta.pantalla} | ${r.resumen.ejecucionMs?.toFixed(1)} ms | ${seq} | ${preocupantes} |` : `| ${r.consulta.id} | ${r.consulta.pantalla} | ${seq} | ${preocupantes} |`)
  }
  L.push('', '## Detalle', '')
  for (const r of resultados) {
    L.push(`### ${r.consulta.id} · ${r.consulta.pantalla}`, '', `Fuente: ${r.consulta.fuente}`, '')
    if (!r.resumen) {
      L.push(`No se pudo explicar: ${r.error}`, '')
      continue
    }
    const s = r.resumen
    if (analyze) L.push(`- Ejecución ${s.ejecucionMs} ms · planificación ${s.planificacionMs} ms · bloques en caché ${s.enCache ?? '—'} · leídos de disco ${s.leidos ?? '—'}.`)
    else L.push(`- Planificación ${s.planificacionMs ?? '—'} ms (sin ejecutar).`)
    L.push(`- Índices usados: ${s.indices.length ? s.indices.join(', ') : 'ninguno'}.`)
    L.push(`- Seq scans: ${s.seqScans.length ? s.seqScans.map((x) => `${x.tabla} (${x.filas ?? '?'} filas${x.descartadas !== null ? `, ${x.descartadas} descartadas` : ''}; tabla ≈ ${filasDe.get(x.tabla) ?? '?'}${esSeqScanPreocupante(x, filasDe.get(x.tabla)) ? ' ← PREOCUPA' : ''})`).join('; ') : 'ninguno'}.`)
    L.push('', '```', ...s.nodos.slice(0, 25), '```', '')
  }
  L.push(
    '## Qué se concluye',
    '',
    '- **Staging no alcanza para decidir índices por el plan**: con unos cientos de intentos el planificador elige seq scan porque es lo más barato. Ninguna consulta pasa de unas decenas de ms ahí (las primeras corridas son en frío). Lo que sí se ve es la *forma*: qué filtra, qué ordena y qué índices existen (`idx_quiz_attempts_user`, `idx_quiz_attempts_classroom`, `idx_quiz_attempts_assignment_user`, `idx_quiz_answers_attempt`, `idx_classrooms_teacher`, `idx_hitos_docente_utm_campana`).',
    '- **Índice agregado (069):** `quiz_attempts (user_id, completed_at DESC)`. `/history` y la ficha piden los últimos N intentos de un alumno; sin él se traen y ordenan todos.',
    '- **No es cuestión de índice:** `alumnos-temas` (`leerTemas`) trae TODOS los intentos abiertos del docente, sin ventana (el acierto de cada tema es de toda la historia). Desde LS320 sus respuestas viajan juntas por tema y acierto (`json_agg` de `{t, c, n}`, una fila por tema y no por pregunta); el recorrido de los intentos sigue siendo el mismo. Lo usan «Hoy», «Esta semana», «Mis alumnos» y la ficha. Es la que más crece con el uso (en la primera corrida, con la caché fría y 99 intentos del docente, tardó unos 35 ms; en caliente, menos de 1 ms: lo que crece es la lectura de `quiz_answers`, no el cómputo). Si en producción pesa, el arreglo es acotar por fecha o resumir en SQL, no indexar.',
    '- **Candidato sin agregar:** un índice que cubra `quiz_answers (quiz_attempt_id) INCLUDE (topic_name, is_correct)` evitaría ir al heap en ese subplan; cuesta escritura en una tabla que sólo crece. Conviene decidirlo con `--solo-explain` en producción antes de crearlo.',
    '- **`progreso_en_vivo` y el embudo:** sin problema de forma (usan `idx_progreso_en_vivo_tarea` y el índice parcial de campaña); el embudo es de uso interno.',
    '',
    'Para ver el plan con el volumen real, sin ejecutar nada: `npx tsx scripts/qa/explain-consultas.ts --solo-explain` (en producción pide la confirmación de siempre).',
    '',
  )
  return L.join('\n') + '\n'
}

run().catch((e) => {
  console.error('Error:', (e as Error).message)
  process.exit(1)
})

/**
 * Tanda BC · BC2 — Una institución FICTICIA en staging, para mirar la página de coordinación
 * con datos: «Instituto Ejemplo BC», una coordinadora, tres docentes y cuatro cursos de distinto
 * tamaño (uno de 3 alumnos, para ver el umbral de privacidad en acción).
 *
 *   npx tsx scripts/seed-staging-institucion.ts --env=staging
 *
 * Todo es inventado: nombres de prueba y mails en `staging.invalid`. Los ids empiezan con
 * `bc-seed-`: el script borra lo anterior de ese prefijo y lo vuelve a crear, así que se puede
 * correr las veces que haga falta. Imprime los ids de la coordinadora y de un docente común
 * (con el ingreso de desarrollo, /sign-in/dev, se entra como ellos).
 *
 * Necesita la migración 066 (instituciones) corrida en staging. Se niega a correr fuera de
 * staging. Para ver las pantallas hace falta además MAESTRIA_INSTITUCIONES=1 en el servidor de
 * desarrollo de staging.
 */
import { resolveDbTarget } from './lib/db-target'

const PREFIJO = 'bc-seed-'
const NOMBRE_DE_LA_INSTITUCION = 'Instituto Ejemplo BC'
const DIA = 86_400_000

interface CursoDeEjemplo {
  clave: string
  nombre: string
  materia: string
  docente: string
  alumnos: number
}

const DOCENTES = [
  { clave: 'doc-1', nombre: 'Docente Ejemplo Uno' },
  { clave: 'doc-2', nombre: 'Docente Ejemplo Dos' },
  { clave: 'doc-3', nombre: 'Docente Ejemplo Tres' },
]

const CURSOS: CursoDeEjemplo[] = [
  { clave: '4a', nombre: '4to A', materia: 'Matemática', docente: 'doc-1', alumnos: 24 },
  { clave: '4b', nombre: '4to B', materia: 'Matemática', docente: 'doc-1', alumnos: 18 },
  { clave: '5a', nombre: '5to A', materia: 'Física', docente: 'doc-2', alumnos: 12 },
  // Menos de 5 alumnos: la coordinación no debe ver sus números.
  { clave: '3c', nombre: '3ro C', materia: 'Matemática', docente: 'doc-3', alumnos: 3 },
]

/** Porcentaje de aciertos que se siembra por tema (los flojos primero). */
const TEMAS: [tema: string, aciertos: number][] = [
  ['Funciones', 35],
  ['Ecuaciones', 60],
  ['Fracciones', 80],
]

async function main() {
  if (!process.argv.includes('--env=staging')) throw new Error('Sólo corre contra staging: agregá --env=staging.')
  const target = await resolveDbTarget({ action: 'siembra de una institución ficticia en staging' })
  if (target.environment !== 'staging') throw new Error(`La base no es staging (${target.environment}). Abortado.`)
  const { sql } = target

  const tabla = (await sql`SELECT to_regclass('instituciones') AS tabla`) as { tabla: string | null }[]
  if (!tabla[0]?.tabla) throw new Error('Falta la migración 066 en staging: npx tsx scripts/run-migration-066.ts --env=staging')

  // Idempotente: lo anterior de este prefijo se va (las claves foráneas en cascada se llevan cursos, intentos y membresías).
  // Solo lo que sembró este script (`creada_por` de los usuarios `bc-seed-`): nunca una institución real que se llame igual.
  await sql`DELETE FROM instituciones WHERE nombre = ${NOMBRE_DE_LA_INSTITUCION} AND creada_por LIKE ${PREFIJO + '%'}`
  await sql`DELETE FROM users WHERE id LIKE ${PREFIJO + '%'}`

  const coordinadora = `${PREFIJO}coord`
  const usuario = async (id: string, nombre: string, rol: 'DOCENTE' | 'ALUMNO') => {
    await sql.query(
      `INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at)
       VALUES ($1, $2, $3, $4, true, false, NOW(), NOW())`,
      [id, `${id}@staging.invalid`, nombre, rol],
    )
  }

  await usuario(coordinadora, 'Coordinadora Ejemplo', 'DOCENTE')
  for (const d of DOCENTES) await usuario(PREFIJO + d.clave, d.nombre, 'DOCENTE')

  const inst = (await sql.query(
    `INSERT INTO instituciones (nombre, creada_por) VALUES ($1, $2) RETURNING id`,
    [NOMBRE_DE_LA_INSTITUCION, coordinadora],
  )) as { id: number }[]
  const institucionId = inst[0].id
  await sql.query(`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES ($1, $2, 'coordinacion')`, [institucionId, coordinadora])
  for (const d of DOCENTES) {
    await sql.query(`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES ($1, $2, 'docente')`, [institucionId, PREFIJO + d.clave])
  }

  let totalAlumnos = 0
  for (const [indice, curso] of CURSOS.entries()) {
    const docenteId = PREFIJO + curso.docente
    const programa = (await sql.query(
      `INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units)
       VALUES ($1, $2, '{}'::jsonb, '[]'::jsonb) RETURNING id`,
      [docenteId, `${curso.materia} ${curso.nombre}`],
    )) as { id: number }[]
    const aula = (await sql.query(
      `INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
       VALUES ($1, $2, $3, $4, 'open') RETURNING id`,
      [docenteId, programa[0].id, curso.nombre, `BCS${String(indice).padStart(3, '0')}`],
    )) as { id: number }[]
    const quiz = (await sql.query(
      `INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions)
       VALUES ($1, $2, $3, $4, 'practico', 'saved', $5::jsonb, 6, '[]'::jsonb) RETURNING id`,
      [docenteId, programa[0].id, `Tarea de ejemplo ${curso.nombre}`, curso.materia, // LS16: `selected_topics` es una lista de { id, name }, no de textos sueltos (con textos, «Mis tareas» se rompía).
      JSON.stringify(TEMAS.map(([t]) => ({ id: t, name: t })))],
    )) as { id: number }[]
    const tarea = (await sql.query(
      `INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES ($1, $2) RETURNING id`,
      [aula[0].id, quiz[0].id],
    )) as { id: number }[]

    for (let n = 1; n <= curso.alumnos; n += 1) {
      const alumnoId = `${PREFIJO}al-${curso.clave}-${n}`
      await usuario(alumnoId, `Alumno Ejemplo ${curso.clave.toUpperCase()}-${n}`, 'ALUMNO')
      await sql.query(
        `INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES ($1, $2, $3, true, 'active')`,
        [aula[0].id, alumnoId, `Alumno Ejemplo ${curso.clave.toUpperCase()}-${n}`],
      )
      // En los cursos grandes entregan casi todos; en el de 18, dos de cada tres.
      if (curso.clave === '4b' && n % 3 === 0) continue

      // Dos preguntas por tema; las que se aciertan salen de repartir el porcentaje del tema entre los alumnos.
      const respuestas: { tema: string; correcta: boolean }[] = []
      for (const [tema, aciertos] of TEMAS) {
        for (let k = 0; k < 2; k += 1) respuestas.push({ tema, correcta: ((n * 2 + k) * 37) % 100 < aciertos })
      }
      const correctas = respuestas.filter((r) => r.correcta).length
      const intento = (await sql.query(
        `INSERT INTO quiz_attempts
           (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id, attempt_number)
         VALUES ($1, $2, 'practico', $3, $4, $5, $6, $7, $8, $9, $10, $11, 1) RETURNING id`,
        [
          alumnoId,
          `${curso.materia} ${curso.nombre}`,
          TEMAS.map(([t]) => t),
          respuestas.length,
          correctas,
          respuestas.length - correctas,
          Math.round((correctas / respuestas.length) * 100) / 10,
          correctas / respuestas.length >= 0.6,
          new Date(Date.now() - ((n % 6) + 1) * DIA).toISOString(),
          aula[0].id,
          tarea[0].id,
        ],
      )) as { id: number }[]
      for (const [i, r] of respuestas.entries()) {
        await sql.query(
          `INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, topic_name, question_text, options, selected_answer, correct_answer, is_correct)
           VALUES ($1, $2, $3, $4, 'Pregunta de ejemplo', '[]'::jsonb, 0, 0, $5)`,
          [intento[0].id, i + 1, `bc-seed-q-${i + 1}`, r.tema, r.correcta],
        )
      }
    }
    totalAlumnos += curso.alumnos
  }

  console.log(`Institución ficticia "${NOMBRE_DE_LA_INSTITUCION}" (id ${institucionId}) con ${CURSOS.length} cursos y ${totalAlumnos} alumnos de ejemplo.`)
  console.log(`Coordinación: ${coordinadora}`)
  console.log(`Docente común: ${PREFIJO}${DOCENTES[0].clave}`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})

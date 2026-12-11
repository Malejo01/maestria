import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * LS279b · Dos docentes con una materia del MISMO nombre, un alumno en los dos grupos: cada docente ve solo el error que
 * nació en SU grupo. Contra la base de STAGING, con datos ficticios `stg-ls279b-*` que se borran al terminar.
 *
 * NO ENTRA AL CI (necesita base): se salta salvo que se pida.
 *   PowerShell:  $env:ERRORES_POR_DOCENTE_STAGING="1"; npx vitest run tests/errores-por-docente-staging.test.ts
 */
const PEDIDO = process.env.ERRORES_POR_DOCENTE_STAGING === '1'
const P = 'stg-ls279b'
const DOCENTE_A = `${P}-doc-a`
const DOCENTE_B = `${P}-doc-b`
const ALUMNO = `${P}-alumno`
const MATERIA = 'Materia LS279b'

/**
 * La base de STAGING por la vía de siempre de los scripts (`resolveDbTarget`, scripts/lib/db-target.ts): elige el archivo con
 * `DB_TARGET=staging` y la marca `deployment_env` de la base manda. En un worktree no hay `.env.staging.local`: se carga el de la
 * carpeta principal (sin imprimirlo ni copiarlo). Si la marca no dice «staging», el test se niega antes de escribir nada.
 */
async function baseDeStaging(): Promise<Sql> {
  const local = join(process.cwd(), '.env.staging.local')
  const principal = join(process.cwd(), '../../../.env.staging.local')
  if (!existsSync(local) && existsSync(principal)) (await import('dotenv')).config({ path: principal })
  process.env.DB_TARGET = 'staging'
  const { resolveDbTarget } = await import('../scripts/lib/db-target')
  const destino = await resolveDbTarget({ action: 'test LS279b (datos ficticios stg-ls279b-*)', destructive: false })
  if (destino.environment !== 'staging' || destino.isRealProduction) throw new Error(`La base marca "${destino.environment}", no staging: el test no corre.`)
  return destino.sql as unknown as Sql
}

type Sql = (strings: TemplateStringsArray, ...valores: unknown[]) => Promise<Record<string, unknown>[]>

describe.skipIf(!PEDIDO)('LS279b · errores frecuentes por docente (staging)', () => {
  let sql: Sql
  let listo = false
  let aulaA = 0
  let aulaB = 0

  async function limpiar() {
    await sql`DELETE FROM student_misconceptions WHERE user_id = ${ALUMNO}`
    await sql`DELETE FROM quiz_attempts WHERE user_id = ${ALUMNO}`
    await sql`DELETE FROM classrooms WHERE teacher_id IN (${DOCENTE_A}, ${DOCENTE_B})`
    await sql`DELETE FROM teacher_programs WHERE user_id IN (${DOCENTE_A}, ${DOCENTE_B})`
    await sql`DELETE FROM users WHERE id IN (${DOCENTE_A}, ${DOCENTE_B}, ${ALUMNO})`
  }

  beforeAll(async () => {
    sql = await baseDeStaging()
    listo = true
    await limpiar()
    for (const id of [DOCENTE_A, DOCENTE_B, ALUMNO]) await sql`INSERT INTO users (id) VALUES (${id})`
    const aulas: number[] = []
    for (const [docente, nombre] of [[DOCENTE_A, 'A'], [DOCENTE_B, 'B']]) {
      const [programa] = await sql`INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${docente}, ${MATERIA}, '{}'::jsonb, '[]'::jsonb) RETURNING id`
      const [aula] = await sql`INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code) VALUES (${docente}, ${programa.id}, ${`${P}-${nombre}`}, ${`${P.toUpperCase()}${nombre}`}) RETURNING id`
      aulas.push(Number(aula.id))
    }
    ;[aulaA, aulaB] = aulas
    // El alumno rindió el tema «Fracciones» en el grupo de A y «Geometría» en el de B.
    for (const [aula, tema] of [[aulaA, 'Fracciones'], [aulaB, 'Geometría']] as const) {
      const [intento] = await sql`
        INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, classroom_id)
        VALUES (${ALUMNO}, ${MATERIA}, 'practico', ARRAY[${tema}], 1, 0, 1, 0, FALSE, ${aula}) RETURNING id`
      await sql`INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, topic_name, question_text, is_correct) VALUES (${intento.id}, 0, 'q-0', ${tema}, 'Pregunta', FALSE)`
    }
    for (const tema of ['Fracciones', 'Geometría', 'Sin respuesta']) {
      await sql`INSERT INTO student_misconceptions (user_id, subject, topic_id, topic_name, misconception_type, tip) VALUES (${ALUMNO}, ${MATERIA}, ${tema}, ${tema}, 'Confusión', ${`pista ${tema}`})`
    }
  }, 60_000)

  afterAll(async () => {
    if (listo) await limpiar()
  })

  const temas = async (docenteId: string, classroomId?: number) => {
    const { leerErroresDelAlumno } = await import('@/lib/errores-del-alumno-server')
    const filas = await leerErroresDelAlumno({ userId: ALUMNO, docenteId, materias: [MATERIA], classroomId, soloAbiertos: true, conPista: true, limite: 10 })
    return filas.map((f) => f.topic_name).sort()
  }

  it('cada docente ve solo el error que nació en su grupo (y nunca uno sin respuesta suya)', async () => {
    expect(await temas(DOCENTE_A)).toEqual(['Fracciones'])
    expect(await temas(DOCENTE_B)).toEqual(['Geometría'])
  })

  it('una vista de un solo grupo se acota a ese grupo; con otro grupo del docente, no ve nada', async () => {
    expect(await temas(DOCENTE_A, aulaA)).toEqual(['Fracciones'])
    expect(await temas(DOCENTE_A, aulaB)).toEqual([])
    expect(await temas(DOCENTE_B, aulaB)).toEqual(['Geometría'])
  })

  it('sin materias, nada (y sin consultar)', async () => {
    const { leerErroresDelAlumno } = await import('@/lib/errores-del-alumno-server')
    expect(await leerErroresDelAlumno({ userId: ALUMNO, docenteId: DOCENTE_A, materias: [], soloAbiertos: true, conPista: false })).toEqual([])
  })
})

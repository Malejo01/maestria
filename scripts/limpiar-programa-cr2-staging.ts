/**
 * L50 · Saca del portal del «Instituto Demo» (staging) el programa que dejó una corrida de e2e/cr2: «Programa Prueba CR2
 * mxx99nsz», de la «Carrera ficticia», con lo que cuelga de él (sus cursos y las materias de esos cursos), y la cuenta
 * docente de esa corrida con su membresía.
 *
 *   npx tsx scripts/limpiar-programa-cr2-staging.ts --env=staging              (seco: muestra qué borraría)
 *   npx tsx scripts/limpiar-programa-cr2-staging.ts --env=staging --aplicar    (borra, todo en una transacción)
 *
 * Se niega si algo de lo que cuelga (cursos, materias, grupos, miembros, resultados) o la cuenta no es `stg-cr2-`, si la
 * cuenta tiene algo suyo fuera de lo que se borra, o si falla cualquier consulta de control.
 */
import { resolveDbTarget } from './lib/db-target'

const SLUG = 'instituto-demo'
const CARRERA = 'Carrera ficticia'
const PROGRAMA = 'Programa Prueba CR2 mxx99nsz'
const PROPIO = 'stg-cr2-'
const CUENTA = 'stg-cr2-docente-mxx99nsz'

async function main() {
  if (!process.argv.includes('--env=staging')) throw new Error('Solo contra staging: agregá --env=staging.')
  const aplicar = process.argv.includes('--aplicar')
  const { sql, environment, isRealProduction } = await resolveDbTarget({ action: 'borrar el programa de prueba CR2 del Instituto Demo', destructive: aplicar })
  if (environment !== 'staging' || isRealProduction) throw new Error(`La base no está marcada staging (dice «${environment}»): no se toca nada.`)

  const programas = (await sql`
    SELECT p.id, p.slug, p.nombre, p.carrera, p.estado, p.creado_por, i.id AS institucion_id
    FROM programas_compartidos p JOIN instituciones i ON i.id = p.institucion_id
    WHERE i.slug = ${SLUG} AND p.carrera = ${CARRERA} AND p.nombre = ${PROGRAMA}
  `) as { id: number; slug: string; nombre: string; carrera: string; estado: string; creado_por: string | null; institucion_id: number }[]
  if (programas.length === 0) {
    console.log('No hay nada que borrar: el programa no está.')
    return
  }
  if (programas.length > 1) throw new Error(`Esperaba un programa y hay ${programas.length}: no se toca nada.`)
  const [programa] = programas

  const cursos = (await sql`
    SELECT id, nombre, docente_id, cerrado_el FROM cursos_institucion WHERE programa_compartido_id = ${programa.id} ORDER BY id
  `) as { id: number; nombre: string; docente_id: string | null; cerrado_el: unknown }[]
  const ids = cursos.map((c) => c.id)
  const materias = (await sql`
    SELECT id, user_id, subject_name, personal, curso_id, programa_compartido_id FROM teacher_programs
    WHERE curso_id = ANY(${ids}::int[]) OR programa_compartido_id = ${programa.id} ORDER BY id
  `) as { id: number; user_id: string; subject_name: string; personal: boolean; curso_id: number | null; programa_compartido_id: number | null }[]
  const materiaIds = materias.map((m) => m.id)
  const [otros] = (await sql`
    SELECT (SELECT COUNT(*) FROM banco_programa_preguntas WHERE programa_id = ${programa.id})::int AS preguntas_del_banco,
           (SELECT COUNT(*) FROM classrooms WHERE teacher_program_id = ANY(${materiaIds}::int[]))::int AS grupos,
           (SELECT COUNT(*) FROM autodidacta_resultados WHERE program_id = ANY(${materiaIds}::int[]))::int AS resultados
  `) as { preguntas_del_banco: number; grupos: number; resultados: number }[]

  console.log(`\nPrograma a borrar: #${programa.id} «${programa.nombre}» (${programa.carrera}, ${programa.estado}), slug ${programa.slug}, creado por ${programa.creado_por ?? '(sin autor)'}`)
  console.log(`Cursos a borrar (${cursos.length}):`)
  for (const c of cursos) console.log(`  #${c.id} «${c.nombre}» · docente ${c.docente_id ?? '(sin docente)'}${c.cerrado_el ? ' · cerrado' : ''}`)
  console.log(`Materias a borrar (${materias.length}):`)
  for (const m of materias) console.log(`  #${m.id} «${m.subject_name}» · de ${m.user_id}${m.personal ? ' · personal' : ''} · curso ${m.curso_id ?? '-'}`)
  console.log(`Cuelgan además: ${otros.preguntas_del_banco} preguntas del banco, ${otros.grupos} grupos, ${otros.resultados} resultados.`)
  // De quién es cada fila que se iría en cascada con las materias. Sin `catch`: si no se puede saber, no se borra.
  const enCascada = (await sql`
    WITH grupos AS (SELECT id, teacher_id FROM classrooms WHERE teacher_program_id = ANY(${materiaIds}::int[]))
    SELECT teacher_id AS user_id FROM grupos
    UNION SELECT user_id FROM classroom_members WHERE classroom_id IN (SELECT id FROM grupos)
    UNION SELECT user_id FROM quiz_attempts WHERE classroom_id IN (SELECT id FROM grupos)
    UNION SELECT user_id FROM teacher_quizzes WHERE teacher_program_id = ANY(${materiaIds}::int[])
    UNION SELECT user_id FROM autodidacta_resultados WHERE program_id = ANY(${materiaIds}::int[])
    UNION SELECT user_id FROM autodidacta_usos WHERE program_id = ANY(${materiaIds}::int[])
    UNION SELECT user_id FROM trabajos_entregados WHERE program_id = ANY(${materiaIds}::int[])
    UNION SELECT user_id FROM resultados_de_examen WHERE materia_id = ANY(${materiaIds}::int[])
    UNION SELECT user_id FROM opiniones_materia WHERE materia_id = ANY(${materiaIds}::int[])
  `) as { user_id: string }[]

  // Informativo: nada de esto se toca.
  const resto = (await sql`
    SELECT nombre FROM programas_compartidos WHERE institucion_id = ${programa.institucion_id} AND carrera = ${CARRERA} AND id <> ${programa.id}
  `) as { nombre: string }[]
  console.log(`Otros programas de «${CARRERA}» en el instituto, que no se tocan: ${resto.length ? resto.map((r) => r.nombre).join(', ') : 'ninguno'}`)
  const cuentas = (await sql`SELECT id, role FROM users WHERE id = ${CUENTA}`) as { id: string; role: string }[]
  const membresias = (await sql`
    SELECT i.slug, m.rol FROM miembros_institucion m JOIN instituciones i ON i.id = m.institucion_id WHERE m.user_id = ${CUENTA}
  `) as { slug: string; rol: string }[]
  // Lo propio de la cuenta por fuera de las materias que se borran: se iría en cascada con ella, así que tiene que ser cero.
  const [suyo] = (await sql`
    SELECT (SELECT COUNT(*) FROM teacher_programs WHERE user_id = ${CUENTA} AND NOT (id = ANY(${materiaIds}::int[])))::int AS materias,
           (SELECT COUNT(*) FROM classrooms WHERE teacher_id = ${CUENTA} AND NOT (teacher_program_id = ANY(${materiaIds}::int[])))::int AS grupos,
           (SELECT COUNT(*) FROM teacher_quizzes WHERE user_id = ${CUENTA} AND NOT (teacher_program_id = ANY(${materiaIds}::int[])))::int AS tareas
  `) as { materias: number; grupos: number; tareas: number }[]
  console.log(`Cuentas a borrar (${cuentas.length}):`)
  for (const u of cuentas) console.log(`  ${u.id} · ${u.role} · suyo: ${suyo.materias} materias, ${suyo.grupos} grupos, ${suyo.tareas} tareas`)
  console.log(`Membresías a borrar (${membresias.length}):`)
  for (const m of membresias) console.log(`  ${CUENTA} en «${m.slug}» como ${m.rol}`)

  const ajenos = [CUENTA, programa.creado_por, ...cursos.map((c) => c.docente_id), ...materias.map((m) => m.user_id), ...enCascada.map((f) => f.user_id)].filter((u): u is string => u !== null && !u.startsWith(PROPIO))
  if (ajenos.length > 0) throw new Error(`Hay filas de cuentas que no son ${PROPIO}*: ${[...new Set(ajenos)].join(', ')}. No se borra nada.`)

  if (suyo.materias + suyo.grupos + suyo.tareas > 0) {
    throw new Error(`${CUENTA} tiene cosas suyas fuera de este programa (${suyo.materias} materias, ${suyo.grupos} grupos, ${suyo.tareas} tareas). No se borra nada.`)
  }

  if (!aplicar) {
    console.log('\nEn seco: no se borró nada. Con --aplicar se borra.')
    return
  }
  await sql.transaction([
    sql`DELETE FROM teacher_programs WHERE id = ANY(${materiaIds}::int[])`,
    sql`DELETE FROM cursos_institucion WHERE id = ANY(${ids}::int[])`,
    sql`DELETE FROM programas_compartidos WHERE id = ${programa.id}`,
    sql`DELETE FROM miembros_institucion WHERE user_id = ${CUENTA}`,
    sql`DELETE FROM users WHERE id = ${CUENTA}`,
  ])
  const [queda] = (await sql`
    SELECT (SELECT COUNT(*) FROM programas_compartidos WHERE id = ${programa.id})::int AS programa,
           (SELECT COUNT(*) FROM cursos_institucion WHERE id = ANY(${ids}::int[]))::int AS cursos,
           (SELECT COUNT(*) FROM miembros_institucion WHERE user_id = ${CUENTA})::int AS membresias,
           (SELECT COUNT(*) FROM users WHERE id = ${CUENTA})::int AS cuentas
  `) as Record<string, number>[]
  console.log(`\nBorrado. Quedan: programa ${queda.programa}, cursos ${queda.cursos}, membresías ${queda.membresias}, cuentas ${queda.cuentas}.`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})

/**
 * EQE5.8 (J10) · Las filas viejas de «A reforzar» que guardaron el id interno del grupo (`classroom-12`) en vez del nombre de la
 * materia. Les pone el nombre de la materia de ese grupo, solo si el alumno está o estuvo en él. No borra nada.
 *
 *   npx tsx scripts/corregir-a-reforzar-classroom.ts                                (staging, en seco)
 *   npx tsx scripts/corregir-a-reforzar-classroom.ts --aplicar                      (staging)
 *   npx tsx scripts/corregir-a-reforzar-classroom.ts --env=production               (producción, en seco)
 *   npx tsx scripts/corregir-a-reforzar-classroom.ts --env=production --aplicar     (pide el id del proyecto)
 *
 * Quedan como estaban: las de un grupo que ya no existe o que no es del alumno, y las que repetirían un tema que ese alumno ya tiene
 * con el nombre bueno. La consola muestra ids y cantidades, nunca nombres.
 */
import { argumentosConEntorno } from './medir-banco-del-programa'
import type { Sql } from './lib/db-target'

interface Fila {
  id: number
  grupo: string
  materia: string | null
  repetida: boolean
}

export async function ejecutar({ sql, aplicar, log }: { sql: Sql; aplicar: boolean; log: (m: string) => void }): Promise<number> {
  const filas = (await sql`
    WITH viejas AS (
      SELECT s.id, s.user_id, s.subject AS grupo, s.topic_id, s.topic_name, p.subject_name AS materia
      FROM student_misconceptions s
      LEFT JOIN classrooms c ON c.id = substring(s.subject FROM '^classroom-([0-9]{1,9})$')::int
        AND EXISTS (SELECT 1 FROM classroom_members m WHERE m.classroom_id = c.id AND m.user_id = s.user_id)
      LEFT JOIN teacher_programs p ON p.id = c.teacher_program_id
      WHERE s.subject ~ '^classroom-[0-9]{1,9}$'
    )
    SELECT v.id, v.grupo, v.materia,
           (EXISTS (SELECT 1 FROM student_misconceptions o WHERE o.user_id = v.user_id AND o.subject = v.materia
                    AND (o.topic_id = v.topic_id OR lower(o.topic_name) = lower(v.topic_name)))
            OR EXISTS (SELECT 1 FROM viejas o WHERE o.id < v.id AND o.user_id = v.user_id AND o.materia = v.materia
                    AND (o.topic_id = v.topic_id OR lower(o.topic_name) = lower(v.topic_name)))) AS repetida
    FROM viejas v ORDER BY v.id
  `) as Fila[]
  const buenas = filas.filter((f) => f.materia && !f.repetida)
  const sinMateria = filas.filter((f) => !f.materia)
  const repetidas = filas.filter((f) => f.materia && f.repetida)
  log(`Filas con «classroom-N»: ${filas.length}`)
  log(`  se corrigen: ${buenas.length}${buenas.length ? ` (${buenas.map((f) => `${f.id}: ${f.grupo}`).join(', ')})` : ''}`)
  log(`  quedan, sin un grupo del alumno: ${sinMateria.length}${sinMateria.length ? ` (${sinMateria.map((f) => f.id).join(', ')})` : ''}`)
  log(`  quedan, el tema ya está con el nombre bueno: ${repetidas.length}${repetidas.length ? ` (${repetidas.map((f) => f.id).join(', ')})` : ''}`)
  if (!aplicar) {
    log('En seco: no se cambió nada. Con --aplicar se guardan.')
    return 0
  }
  if (buenas.length === 0) return 0
  const cambiadas = (await sql`
    UPDATE student_misconceptions s SET subject = t.materia
    FROM unnest(${buenas.map((f) => Number(f.id))}::int[], ${buenas.map((f) => f.grupo)}::text[], ${buenas.map((f) => f.materia)}::text[]) AS t(id, grupo, materia)
    WHERE s.id = t.id AND s.subject = t.grupo
    RETURNING s.id
  `) as unknown[]
  log(`Listo: ${cambiadas.length} filas corregidas.`)
  return cambiadas.length
}

async function main() {
  const { argv, pedido } = argumentosConEntorno(process.argv.slice(2), process.env)
  // db-target lee la bandera de process.argv.
  if (!process.argv.some((a) => a.startsWith('--env='))) process.argv.push(`--env=${pedido}`)
  const ajena = argv.find((a) => a !== '--aplicar' && !a.startsWith('--env='))
  if (ajena) throw new Error(`No conozco «${ajena}».`)
  const aplicar = argv.includes('--aplicar')
  const { resolveDbTarget } = await import('./lib/db-target')
  const target = await resolveDbTarget({ action: `corregir «A reforzar» con classroom-N${aplicar ? '' : ' (en seco)'}`, destructive: aplicar })
  if (target.isRealProduction && pedido !== 'production') throw new Error(`Se pidió «${pedido}» pero el destino es PRODUCCIÓN. Para producción: --env=production.`)
  await ejecutar({ sql: target.sql, aplicar, log: (m) => console.log(m) })
}

if (/corregir-a-reforzar-classroom\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error('❌', e instanceof Error ? e.message : e)
    process.exit(1)
  })
}

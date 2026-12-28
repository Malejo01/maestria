import { sql } from '@/lib/db'

/**
 * L37 (C516) · El instituto del que esta cuenta fue parte y ya no es. Quitar borra la membresía, así que se mira lo que queda: la
 * invitación que usó para sumarse o un curso que armó ahí. Solo se llama con las llaves prendidas y sin membresía actual.
 */
export async function institucionDeLaQueSalio(userId: string): Promise<{ nombre: string } | null> {
  const filas = (await sql`
    SELECT i.nombre
    FROM (
      SELECT institucion_id, usada_el AS cuando FROM invitaciones_institucion WHERE usada_por = ${userId}
      UNION ALL
      SELECT institucion_id, cerrado_el AS cuando FROM cursos_institucion WHERE docente_id = ${userId}
    ) antes
    JOIN instituciones i ON i.id = antes.institucion_id
    ORDER BY antes.cuando DESC NULLS LAST
    LIMIT 1
  `) as { nombre: string }[]
  return filas[0] ? { nombre: filas[0].nombre } : null
}

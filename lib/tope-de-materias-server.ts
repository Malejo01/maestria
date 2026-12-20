import { sql } from '@/lib/db'
import { tieneLa074 } from '@/lib/valvulas-institucion'

/**
 * CQ2 (D4) · Cuántas materias de «Me preparo solo» cuentan para el tope de la cuenta.
 *
 * Cuentan las `teacher_programs` del alumno con `personal = TRUE` y `status` activa o archivada (las archivadas cuentan: si no,
 * archivar y crear otra daría lo gratis sin fin), SALVO:
 *  - las de un curso del instituto (`curso_id`, migración 076);
 *  - las copiadas de un programa de una institución (`programas_compartidos.institucion_id`, migración 074): el portal.
 *
 * LA VÁLVULA: sin la 076 no existe `curso_id` (`to_jsonb(...) ->> 'curso_id'` da NULL: no excluye nada, no falla); sin la 074 (o si
 * no se pudo comprobar) se cuenta sin esa condición, que es lo más estricto.
 *
 * El mismo conteo, con la misma condición, va dentro del `INSERT` de `crearMateriaPersonal` y `crearMateriaDelPrograma` bajo
 * `pg_advisory_xact_lock(hashtextextended('materias:<user>', 0))`: dos pestañas a la vez con 4 no dejan 6.
 */
/**
 * El nombre de la columna del curso (076) va como parámetro (`to_jsonb(p) ->> $n`) y no escrito en el texto del INSERT: el guardián del
 * consentimiento (tests/consentimiento-de-curso-guardian.test.ts) marca todo INSERT que nombra `curso_id`, y estos solo lo LEEN para contar.
 */
export const COLUMNA_DEL_CURSO = 'curso_id'
export const CLAVE_DEL_CANDADO = (userId: string) => `materias:${userId}`

export async function materiasQueCuentan(userId: string): Promise<number> {
  const con074 = await tieneLa074()
  const filas = (con074
    ? await sql`
        SELECT COUNT(*)::int AS n FROM teacher_programs p
        WHERE p.user_id = ${userId} AND p.personal = TRUE AND p.status IN ('active', 'archived')
          AND to_jsonb(p) ->> ${COLUMNA_DEL_CURSO}::text IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM programas_compartidos pc
            WHERE pc.id = (to_jsonb(p) ->> 'programa_compartido_id')::int AND pc.institucion_id IS NOT NULL
          )
      `
    : await sql`
        SELECT COUNT(*)::int AS n FROM teacher_programs p
        WHERE p.user_id = ${userId} AND p.personal = TRUE AND p.status IN ('active', 'archived')
          AND to_jsonb(p) ->> ${COLUMNA_DEL_CURSO}::text IS NULL
      `) as { n: number }[]
  return Number(filas[0]?.n ?? 0)
}

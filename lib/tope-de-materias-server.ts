import { sql } from '@/lib/db'
import { tieneLa074, tieneLa076 } from '@/lib/valvulas-institucion'

/**
 * CQ2 (D4) · Cuántas materias de «Me preparo solo» cuentan para el tope de la cuenta.
 *
 * Cuentan las `teacher_programs` del alumno con `personal = TRUE` y `status` activa o archivada (las archivadas cuentan: si no,
 * archivar y crear otra daría lo gratis sin fin), SALVO:
 *  - las de un curso del instituto (`curso_id`, migración 076);
 *  - las copiadas de un programa de una institución (`programas_compartidos.institucion_id`, migración 074): el portal.
 *
 * LA VÁLVULA: sin la 076 no existe `curso_id`, y esa variante del texto no lo nombra (como `sin-076` del guardián del consentimiento);
 * sin la 074 (o si no se pudo comprobar) se cuenta sin la condición del portal, que es lo más estricto. Con la 076 se da por hecha la
 * 074 (es posterior). Las variantes con `curso_id` van marcadas «solo-cuenta-curso» en el INSERT (ver el guardián).
 *
 * El mismo conteo, con la misma condición, va dentro del `INSERT` de `crearMateriaPersonal` y `crearMateriaDelPrograma` bajo
 * `pg_advisory_xact_lock(hashtextextended('materias:<user>', 0))`: dos pestañas a la vez con 4 no dejan 6.
 */
export const CLAVE_DEL_CANDADO = (userId: string) => `materias:${userId}`

export async function materiasQueCuentan(userId: string): Promise<number> {
  const con076 = await tieneLa076()
  const con074 = con076 || (await tieneLa074())
  const filas = (con076
    ? await sql`
        SELECT COUNT(*)::int AS n FROM teacher_programs p
        WHERE p.user_id = ${userId} AND p.personal = TRUE AND p.status IN ('active', 'archived')
          AND p.curso_id IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM programas_compartidos pc
            WHERE pc.id = (to_jsonb(p) ->> 'programa_compartido_id')::int AND pc.institucion_id IS NOT NULL
          )
      `
    : con074
      ? await sql`
        SELECT COUNT(*)::int AS n FROM teacher_programs p
        WHERE p.user_id = ${userId} AND p.personal = TRUE AND p.status IN ('active', 'archived')
          AND NOT EXISTS (
            SELECT 1 FROM programas_compartidos pc
            WHERE pc.id = (to_jsonb(p) ->> 'programa_compartido_id')::int AND pc.institucion_id IS NOT NULL
          )
      `
      : await sql`
        SELECT COUNT(*)::int AS n FROM teacher_programs p
        WHERE p.user_id = ${userId} AND p.personal = TRUE AND p.status IN ('active', 'archived')
      `) as { n: number }[]
  return Number(filas[0]?.n ?? 0)
}
